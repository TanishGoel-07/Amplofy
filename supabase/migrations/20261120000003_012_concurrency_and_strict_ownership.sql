-- ============================================================================
-- AMPLOFY MIGRATION: 012_concurrency_and_strict_ownership.sql
-- 1. Strict server-side identity & ownership enforcement:
--    - Sellers cannot spoof seller_id/owner_id; derived strictly from auth.uid()
--    - Sellers can ONLY modify their own listings, prices, packages & orders
--    - Buyers cannot supply prices, seller_id, buyer_id, or payment status
-- 2. Concurrency-safe atomic checkout & payment finalization RPCs:
--    - Row-level locking (SELECT ... FOR UPDATE) prevents overselling when
--      multiple buyers attempt to purchase the same item simultaneously
--    - Idempotency keys prevent duplicate orders on double-clicks/retries
--    - Atomic payment capture prevents race conditions between client verify
--      and asynchronous gateway webhooks
-- ============================================================================

-- ============ 1. CONCURRENCY & RESERVATION COLUMNS ============
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'reserved_quantity'
  ) THEN
    ALTER TABLE public.listings ADD COLUMN reserved_quantity integer NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'quantity'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'reservation_expires_at'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN reservation_expires_at timestamptz;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'idempotency_key'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN idempotency_key text UNIQUE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_reservation_expiry
  ON public.orders(listing_id, reservation_expires_at)
  WHERE payment_status = 'pending';

-- ============ 2. STRICT SERVER-SIDE IDENTITY & OWNERSHIP TRIGGERS ============

-- A. STARTUPS: owner_id always derived from auth.uid(); immutable on UPDATE
CREATE OR REPLACE FUNCTION public.enforce_startup_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.owner_id IS NULL THEN
    NEW.owner_id := auth.uid();
  END IF;

  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_super_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.owner_id := auth.uid();
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
        RAISE EXCEPTION 'Startup owner_id cannot be reassigned';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS startups_enforce_ownership ON public.startups;
CREATE TRIGGER startups_enforce_ownership
  BEFORE INSERT OR UPDATE ON public.startups
  FOR EACH ROW EXECUTE FUNCTION public.enforce_startup_ownership();

-- B. LISTINGS: seller_id always derived from auth.uid(); immutable on UPDATE;
--    seller can only attach startups they actually own
CREATE OR REPLACE FUNCTION public.enforce_listing_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.seller_id IS NULL THEN
    NEW.seller_id := auth.uid();
  END IF;

  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_super_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.seller_id := auth.uid();
      NEW.reserved_quantity := 0;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.seller_id IS DISTINCT FROM OLD.seller_id THEN
        RAISE EXCEPTION 'Listing seller_id cannot be changed or spoofed';
      END IF;
      IF NEW.reserved_quantity IS DISTINCT FROM OLD.reserved_quantity THEN
        RAISE EXCEPTION 'reserved_quantity is server-managed';
      END IF;
    END IF;

    IF NEW.startup_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.startups s
        WHERE s.id = NEW.startup_id AND s.owner_id = auth.uid()
      ) THEN
        RAISE EXCEPTION 'You can only attach listings to startups you own';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS listings_enforce_ownership ON public.listings;
CREATE TRIGGER listings_enforce_ownership
  BEFORE INSERT OR UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_listing_ownership();

-- C. SERVICE PACKAGES: add explicit WITH CHECK so sellers can only create/update packages on their own listings
DROP POLICY IF EXISTS "service_packages_manage_owner" ON public.service_packages;
CREATE POLICY "service_packages_manage_owner"
  ON public.service_packages FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.listings WHERE id = service_packages.listing_id AND seller_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.listings WHERE id = service_packages.listing_id AND seller_id = auth.uid())
  );

-- D. ORDERS: buyer_id always derived from auth.uid(); buyer can NEVER set price/seller/status;
--    seller has full control over their own order's parameters (status + unpaid quote amount) and no one else's
CREATE OR REPLACE FUNCTION public.enforce_order_insert_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_price numeric(10,2);
  v_seller_id uuid;
  v_startup_id uuid;
  v_is_privileged boolean := (
    COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR public.is_super_admin()
  );
BEGIN
  -- Always populate buyer_id from auth.uid() if not set (and force it for non-privileged callers)
  IF NOT v_is_privileged OR NEW.buyer_id IS NULL THEN
    NEW.buyer_id := auth.uid();
  END IF;

  -- Resolve seller/price from DB whenever caller is non-privileged OR omitted seller_id
  IF NOT v_is_privileged OR NEW.seller_id IS NULL THEN
    IF NOT v_is_privileged THEN
      NEW.status := 'pending';
      NEW.payment_status := 'unpaid';
      NEW.payment_ref := NULL;
      NEW.currency := 'INR';
    ELSE
      NEW.status := COALESCE(NEW.status, 'pending');
      NEW.payment_status := COALESCE(NEW.payment_status, 'unpaid');
      NEW.currency := COALESCE(NEW.currency, 'INR');
    END IF;
    NEW.quantity := GREATEST(COALESCE(NEW.quantity, 1), 1);

    IF NEW.package_id IS NOT NULL THEN
      SELECT sp.price, l.seller_id, l.startup_id
      INTO v_price, v_seller_id, v_startup_id
      FROM public.service_packages sp
      JOIN public.listings l ON l.id = sp.listing_id
      WHERE sp.id = NEW.package_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid package_id';
      END IF;
      IF NOT v_is_privileged OR COALESCE(NEW.amount, 0) = 0 THEN
        NEW.amount := v_price * NEW.quantity;
      END IF;
      NEW.seller_id := v_seller_id;
      NEW.startup_id := COALESCE(NEW.startup_id, v_startup_id);
    ELSIF NEW.listing_id IS NOT NULL THEN
      SELECT l.base_price, l.seller_id, l.startup_id
      INTO v_price, v_seller_id, v_startup_id
      FROM public.listings l
      WHERE l.id = NEW.listing_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid listing_id';
      END IF;
      IF NOT v_is_privileged OR COALESCE(NEW.amount, 0) = 0 THEN
        NEW.amount := v_price * NEW.quantity;
      END IF;
      NEW.seller_id := v_seller_id;
      NEW.startup_id := COALESCE(NEW.startup_id, v_startup_id);
    ELSIF NEW.startup_id IS NOT NULL THEN
      SELECT s.owner_id INTO v_seller_id
      FROM public.startups s
      WHERE s.id = NEW.startup_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid startup_id';
      END IF;
      IF NOT v_is_privileged THEN
        NEW.amount := 0;
      END IF;
      NEW.seller_id := v_seller_id;
    ELSE
      RAISE EXCEPTION 'Order must reference a listing, package, or startup';
    END IF;

    IF NOT v_is_privileged AND NEW.seller_id = NEW.buyer_id THEN
      RAISE EXCEPTION 'You cannot place an order on your own listing';
    END IF;

    NEW.amount_paise := ROUND(COALESCE(NEW.amount, 0) * 100)::bigint;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_order_payment_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_super_admin() THEN

    -- Nobody (buyer or seller) can spoof ownership, payment verification, or referenced item
    IF NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
       OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
       OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
       OR NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.startup_id IS DISTINCT FROM OLD.startup_id
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
       OR NEW.currency IS DISTINCT FROM OLD.currency THEN
      RAISE EXCEPTION 'Protected order ownership or gateway payment fields cannot be modified from client';
    END IF;

    IF v_uid = OLD.buyer_id THEN
      -- Buyer can ONLY inspect and confirm delivery/review/cancel; NEVER alter price or quantity
      IF NEW.amount IS DISTINCT FROM OLD.amount
         OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
         OR NEW.quantity IS DISTINCT FROM OLD.quantity THEN
        RAISE EXCEPTION 'Buyer cannot modify order pricing or quantity';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT (
          (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'delivered' AND NEW.status = 'completed')
          OR (OLD.status = 'completed' AND NEW.status = 'reviewed')
          OR (OLD.status IN ('pending', 'inquiry', 'quote_sent', 'accepted') AND NEW.status = 'cancelled')
        ) THEN
          RAISE EXCEPTION 'Invalid buyer order status transition from % to %', OLD.status, NEW.status;
        END IF;
      END IF;

    ELSIF v_uid = OLD.seller_id THEN
      -- Seller has full control over their own order's parameters (status, and custom quote price while unpaid)
      IF (NEW.amount IS DISTINCT FROM OLD.amount OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise) THEN
        IF OLD.payment_status <> 'unpaid' THEN
          RAISE EXCEPTION 'Order price cannot be changed after payment has been initiated or completed';
        END IF;
        NEW.amount_paise := ROUND(COALESCE(NEW.amount, 0) * 100)::bigint;
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NOT (
          (OLD.status IN ('pending', 'inquiry') AND NEW.status IN ('quote_sent', 'accepted', 'in_progress'))
          OR (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'accepted' AND NEW.status = 'in_progress')
          OR (OLD.status = 'in_progress' AND NEW.status = 'delivered')
          OR (OLD.status IN ('pending', 'inquiry', 'quote_sent', 'accepted') AND NEW.status = 'cancelled')
        ) THEN
          RAISE EXCEPTION 'Invalid seller order status transition from % to %', OLD.status, NEW.status;
        END IF;
      END IF;

    ELSE
      RAISE EXCEPTION 'Unauthorized order modification';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- ============ 3. CONCURRENCY-SAFE ATOMIC CHECKOUT & PAYMENT RPCs ============

-- Atomic reservation + order creation with SELECT ... FOR UPDATE row locking
CREATE OR REPLACE FUNCTION public.reserve_and_create_order(
  p_buyer_id uuid,
  p_listing_id uuid DEFAULT NULL,
  p_package_id uuid DEFAULT NULL,
  p_quantity integer DEFAULT 1,
  p_preferred_method text DEFAULT 'card',
  p_inquiry_message text DEFAULT '',
  p_is_encrypted boolean DEFAULT false,
  p_idempotency_key text DEFAULT NULL,
  p_existing_order_id uuid DEFAULT NULL,
  p_is_super_admin boolean DEFAULT false
)
RETURNS TABLE (
  order_id uuid,
  seller_id uuid,
  amount numeric,
  amount_paise bigint,
  currency text,
  already_existed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_listing public.listings%ROWTYPE;
  v_pkg public.service_packages%ROWTYPE;
  v_qty integer := GREATEST(COALESCE(p_quantity, 1), 1);
  v_target_listing_id uuid := p_listing_id;
  v_unit_price numeric(10,2);
  v_total_amount numeric(10,2);
  v_total_paise bigint;
  v_released integer;
  v_new_order_id uuid;
BEGIN
  -- 1. Idempotency shortcut for concurrent double-clicks/retries
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = p_idempotency_key AND buyer_id = p_buyer_id
    FOR UPDATE;

    IF FOUND THEN
      RETURN QUERY SELECT v_existing.id, v_existing.seller_id, v_existing.amount, v_existing.amount_paise, v_existing.currency, true;
      RETURN;
    END IF;
  END IF;

  -- 2. Paying an existing unpaid order
  IF p_existing_order_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE id = p_existing_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Order not found';
    END IF;
    IF v_existing.buyer_id <> p_buyer_id AND NOT p_is_super_admin THEN
      RAISE EXCEPTION 'Forbidden: you do not own this order';
    END IF;
    IF v_existing.payment_status = 'paid' THEN
      RAISE EXCEPTION 'Order is already paid';
    END IF;

    UPDATE public.orders
    SET payment_status = 'pending',
        payment_method = p_preferred_method,
        reservation_expires_at = now() + interval '15 minutes'
    WHERE id = v_existing.id;

    RETURN QUERY SELECT v_existing.id, v_existing.seller_id, v_existing.amount, v_existing.amount_paise, v_existing.currency, false;
    RETURN;
  END IF;

  -- 3. Resolve package -> listing if package_id provided
  IF p_package_id IS NOT NULL THEN
    SELECT * INTO v_pkg
    FROM public.service_packages
    WHERE id = p_package_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected service package not found';
    END IF;
    v_target_listing_id := v_pkg.listing_id;
  END IF;

  IF v_target_listing_id IS NULL THEN
    RAISE EXCEPTION 'listingId or packageId is required';
  END IF;

  -- 4. Acquire row-level lock on the listing so concurrent buyers serialize cleanly per item
  SELECT * INTO v_listing
  FROM public.listings
  WHERE id = v_target_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.seller_id = p_buyer_id AND NOT p_is_super_admin THEN
    RAISE EXCEPTION 'You cannot purchase your own listing';
  END IF;

  -- 5. Reclaim expired unpaid reservations for this listing automatically
  IF v_listing.type = 'product' THEN
    WITH expired AS (
      UPDATE public.orders
      SET payment_status = 'failed',
          reservation_expires_at = NULL
      WHERE listing_id = v_listing.id
        AND payment_status = 'pending'
        AND reservation_expires_at IS NOT NULL
        AND reservation_expires_at < now()
      RETURNING quantity
    )
    SELECT COALESCE(SUM(quantity), 0) INTO v_released FROM expired;

    IF v_released > 0 THEN
      v_listing.reserved_quantity := GREATEST(v_listing.reserved_quantity - v_released, 0);
      UPDATE public.listings
      SET reserved_quantity = v_listing.reserved_quantity
      WHERE id = v_listing.id;
    END IF;

    -- Verify available stock atomically under row lock
    IF v_listing.transaction_status = 'sold' OR (v_listing.quantity - v_listing.reserved_quantity) < v_qty THEN
      RAISE EXCEPTION 'Item is currently out of stock or reserved by another buyer';
    END IF;

    UPDATE public.listings
    SET reserved_quantity = reserved_quantity + v_qty
    WHERE id = v_listing.id;
  END IF;

  -- 6. Authoritative server-side pricing
  v_unit_price := COALESCE(v_pkg.price, v_listing.base_price);
  v_total_amount := v_unit_price * v_qty;
  v_total_paise := ROUND(v_total_amount * 100)::bigint;

  IF v_total_paise < 100 THEN
    RAISE EXCEPTION 'Order amount must be at least ₹1.00 (100 paise)';
  END IF;

  -- 7. Insert order atomically
  INSERT INTO public.orders (
    listing_id,
    package_id,
    buyer_id,
    seller_id,
    startup_id,
    status,
    amount,
    amount_paise,
    currency,
    quantity,
    payment_status,
    payment_method,
    inquiry_message,
    is_encrypted,
    reservation_expires_at,
    idempotency_key
  )
  VALUES (
    v_listing.id,
    p_package_id,
    p_buyer_id,
    v_listing.seller_id,
    v_listing.startup_id,
    'pending',
    v_total_amount,
    v_total_paise,
    'INR',
    v_qty,
    'pending',
    p_preferred_method,
    COALESCE(p_inquiry_message, ''),
    COALESCE(p_is_encrypted, false),
    now() + interval '15 minutes',
    p_idempotency_key
  )
  RETURNING id INTO v_new_order_id;

  IF COALESCE(p_inquiry_message, '') <> '' THEN
    INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
    VALUES (v_new_order_id, p_buyer_id, p_inquiry_message, COALESCE(p_is_encrypted, false));
  END IF;

  RETURN QUERY SELECT v_new_order_id, v_listing.seller_id, v_total_amount, v_total_paise, 'INR'::text, false;
END;
$$;

-- Atomic payment capture (race-safe between client verify-payment and async gateway webhook)
CREATE OR REPLACE FUNCTION public.finalize_payment_capture(
  p_gateway_order_id text,
  p_gateway_payment_id text,
  p_gateway_signature text DEFAULT NULL,
  p_method text DEFAULT NULL,
  p_method_details jsonb DEFAULT '{}'::jsonb,
  p_webhook_event_id text DEFAULT NULL
)
RETURNS TABLE (
  order_id uuid,
  already_captured boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record public.payment_records%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_listing public.listings%ROWTYPE;
  v_new_qty integer;
  v_new_reserved integer;
BEGIN
  -- Lock payment_record row so concurrent verify + webhook cannot double-decrement inventory
  SELECT * INTO v_record
  FROM public.payment_records
  WHERE gateway_order_id = p_gateway_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found for gateway_order_id %', p_gateway_order_id;
  END IF;

  IF v_record.status = 'captured' THEN
    RETURN QUERY SELECT v_record.order_id, true;
    RETURN;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_record.order_id
  FOR UPDATE;

  UPDATE public.payment_records
  SET gateway_payment_id = COALESCE(p_gateway_payment_id, gateway_payment_id),
      gateway_signature = COALESCE(p_gateway_signature, gateway_signature),
      method = COALESCE(p_method, method),
      method_details = CASE WHEN p_method_details IS NOT NULL AND p_method_details <> '{}'::jsonb THEN p_method_details ELSE method_details END,
      status = 'captured',
      failure_reason = NULL,
      webhook_event_id = COALESCE(p_webhook_event_id, webhook_event_id),
      verified_at = now()
  WHERE id = v_record.id;

  UPDATE public.orders
  SET payment_status = 'paid',
      payment_ref = COALESCE(p_gateway_payment_id, payment_ref),
      payment_method = COALESCE(p_method, payment_method),
      status = CASE WHEN status IN ('pending', 'inquiry', 'accepted') THEN 'in_progress' ELSE status END,
      reservation_expires_at = NULL
  WHERE id = v_order.id;

  -- Commit reserved inventory for physical products
  IF v_order.listing_id IS NOT NULL THEN
    SELECT * INTO v_listing
    FROM public.listings
    WHERE id = v_order.listing_id
    FOR UPDATE;

    IF FOUND AND v_listing.type = 'product' THEN
      v_new_qty := GREATEST(v_listing.quantity - COALESCE(v_order.quantity, 1), 0);
      v_new_reserved := GREATEST(v_listing.reserved_quantity - COALESCE(v_order.quantity, 1), 0);
      UPDATE public.listings
      SET quantity = v_new_qty,
          reserved_quantity = v_new_reserved,
          transaction_status = CASE WHEN v_new_qty = 0 THEN 'sold' ELSE transaction_status END
      WHERE id = v_listing.id;
    END IF;
  END IF;

  RETURN QUERY SELECT v_order.id, false;
END;
$$;

-- Atomic failure & reservation release
CREATE OR REPLACE FUNCTION public.release_payment_failure(
  p_gateway_order_id text,
  p_gateway_payment_id text DEFAULT NULL,
  p_failure_reason text DEFAULT 'Payment failed',
  p_method text DEFAULT NULL,
  p_method_details jsonb DEFAULT '{}'::jsonb,
  p_webhook_event_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record public.payment_records%ROWTYPE;
  v_order public.orders%ROWTYPE;
BEGIN
  SELECT * INTO v_record
  FROM public.payment_records
  WHERE gateway_order_id = p_gateway_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_record.status IN ('captured', 'refunded') THEN
    RETURN;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_record.order_id
  FOR UPDATE;

  UPDATE public.payment_records
  SET gateway_payment_id = COALESCE(p_gateway_payment_id, gateway_payment_id),
      status = 'failed',
      failure_reason = p_failure_reason,
      method = COALESCE(p_method, method),
      method_details = CASE WHEN p_method_details IS NOT NULL AND p_method_details <> '{}'::jsonb THEN p_method_details ELSE method_details END,
      webhook_event_id = COALESCE(p_webhook_event_id, webhook_event_id)
  WHERE id = v_record.id;

  IF v_order.payment_status <> 'paid' THEN
    UPDATE public.orders
    SET payment_status = 'failed',
        reservation_expires_at = NULL
    WHERE id = v_order.id;

    -- Release reserved stock immediately if this order held a reservation
    IF v_order.listing_id IS NOT NULL AND v_order.reservation_expires_at IS NOT NULL THEN
      UPDATE public.listings
      SET reserved_quantity = GREATEST(reserved_quantity - COALESCE(v_order.quantity, 1), 0)
      WHERE id = v_order.listing_id AND type = 'product';
    END IF;
  END IF;
END;
$$;

-- Lock down RPC execution strictly to service_role (Edge Functions only, never direct client RPC)
REVOKE EXECUTE ON FUNCTION public.reserve_and_create_order(uuid, uuid, uuid, integer, text, text, boolean, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_payment_capture(text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.release_payment_failure(text, text, text, text, jsonb, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reserve_and_create_order(uuid, uuid, uuid, integer, text, text, boolean, text, uuid, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_payment_capture(text, text, text, text, jsonb, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_payment_failure(text, text, text, text, jsonb, text) TO service_role;
