-- ============================================================================
-- AMPLOFY MIGRATION: 014_auto_capacity_and_shutoff.sql
-- Automatic Capacity / Slot Enforcement & Auto-Shutoff for BOTH Services & Products
-- - Seller keeps manual Out-of-Stock toggle + can set/update available slots (quantity)
-- - System AUTOMATICALLY shuts off accepting_orders & marks out_of_stock as soon as
--   available capacity (quantity - reserved_quantity) reaches 0 — even if seller forgets
-- - Automatically notifies seller on auto-shutoff
-- - Restores slots & auto-reopens ONLY if system auto-closed (respects manual shutoff)
-- ============================================================================

-- ============ 1. CAPACITY TRACKING COLUMNS ON LISTINGS ============
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'track_capacity'
  ) THEN
    ALTER TABLE public.listings ADD COLUMN track_capacity boolean NOT NULL DEFAULT true;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'auto_closed_out_of_stock'
  ) THEN
    ALTER TABLE public.listings ADD COLUMN auto_closed_out_of_stock boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- Protect auto_closed_out_of_stock & reserved_quantity from direct client tampering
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
      NEW.auto_closed_out_of_stock := false;
      NEW.quantity := GREATEST(COALESCE(NEW.quantity, 1), 0);
      IF NEW.track_capacity AND NEW.quantity = 0 THEN
        NEW.accepting_orders := false;
        NEW.transaction_status := 'out_of_stock';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.seller_id IS DISTINCT FROM OLD.seller_id THEN
        RAISE EXCEPTION 'Listing seller_id cannot be changed or spoofed';
      END IF;
      IF NEW.reserved_quantity IS DISTINCT FROM OLD.reserved_quantity THEN
        RAISE EXCEPTION 'reserved_quantity is server-managed';
      END IF;
      IF NEW.quantity < 0 THEN
        RAISE EXCEPTION 'quantity cannot be negative';
      END IF;
      -- Auto-enforce out_of_stock if seller lowers quantity to <= reserved_quantity
      IF NEW.track_capacity AND (NEW.quantity - OLD.reserved_quantity) <= 0 THEN
        NEW.accepting_orders := false;
        NEW.transaction_status := 'out_of_stock';
        NEW.auto_closed_out_of_stock := true;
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

-- ============ 2. ATOMIC ONLINE CHECKOUT RESERVATION + AUTO-SHUTOFF ============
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
  v_remaining integer;
  v_new_order_id uuid;
BEGIN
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
    IF v_existing.status = 'cancelled' THEN
      RAISE EXCEPTION 'Cannot pay for a cancelled order';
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

  -- Lock listing row so simultaneous buyers serialize cleanly per listing (zero overselling)
  SELECT * INTO v_listing
  FROM public.listings
  WHERE id = v_target_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  -- Reclaim expired 15-minute unpaid reservations BEFORE checking availability
  IF v_listing.track_capacity THEN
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
      SET reserved_quantity = v_listing.reserved_quantity,
          accepting_orders = CASE
            WHEN auto_closed_out_of_stock AND (quantity - v_listing.reserved_quantity) > 0 THEN true
            ELSE accepting_orders
          END,
          transaction_status = CASE
            WHEN auto_closed_out_of_stock AND (quantity - v_listing.reserved_quantity) > 0 THEN 'available'
            ELSE transaction_status
          END,
          auto_closed_out_of_stock = CASE
            WHEN auto_closed_out_of_stock AND (quantity - v_listing.reserved_quantity) > 0 THEN false
            ELSE auto_closed_out_of_stock
          END
      WHERE id = v_listing.id
      RETURNING * INTO v_listing;
    END IF;
  END IF;

  IF NOT v_listing.accepting_orders
     OR v_listing.status IN ('paused', 'draft', 'sold')
     OR v_listing.transaction_status IN ('out_of_stock', 'sold') THEN
    RAISE EXCEPTION 'This item is currently out of stock or not accepting new orders';
  END IF;

  IF v_listing.seller_id = p_buyer_id AND NOT p_is_super_admin THEN
    RAISE EXCEPTION 'You cannot purchase your own listing';
  END IF;

  -- Enforce capacity for BOTH products AND services whenever track_capacity = true
  IF v_listing.track_capacity THEN
    v_remaining := v_listing.quantity - v_listing.reserved_quantity;
    IF v_remaining < v_qty THEN
      RAISE EXCEPTION 'Sold out — only % slot(s) remaining and currently reserved by other buyers', GREATEST(v_remaining, 0);
    END IF;

    v_remaining := v_remaining - v_qty;

    UPDATE public.listings
    SET reserved_quantity = reserved_quantity + v_qty,
        -- AUTO-SHUTOFF as soon as remaining slots reach 0
        accepting_orders = CASE WHEN v_remaining <= 0 THEN false ELSE accepting_orders END,
        transaction_status = CASE WHEN v_remaining <= 0 THEN 'out_of_stock' ELSE transaction_status END,
        auto_closed_out_of_stock = CASE WHEN v_remaining <= 0 THEN true ELSE auto_closed_out_of_stock END
    WHERE id = v_listing.id;

    IF v_remaining <= 0 THEN
      INSERT INTO public.notifications (user_id, type, title, description, link)
      VALUES (
        v_listing.seller_id,
        'order',
        'Listing Automatically Marked Out of Stock',
        format('"%s" has reached 0 remaining slots and was automatically closed to prevent overselling. Restock quantity from your dashboard to reopen.', v_listing.title),
        '/dashboard'
      );
    END IF;
  END IF;

  v_unit_price := COALESCE(v_pkg.price, v_listing.base_price);
  v_total_amount := v_unit_price * v_qty;
  v_total_paise := ROUND(v_total_amount * 100)::bigint;

  IF v_total_paise < 100 THEN
    RAISE EXCEPTION 'Order amount must be at least ₹1.00 (100 paise)';
  END IF;

  INSERT INTO public.orders (
    listing_id, package_id, buyer_id, seller_id, startup_id,
    status, amount, amount_paise, currency, quantity,
    payment_status, payment_method, inquiry_message, is_encrypted,
    reservation_expires_at, idempotency_key
  )
  VALUES (
    v_listing.id, p_package_id, p_buyer_id, v_listing.seller_id, v_listing.startup_id,
    'pending', v_total_amount, v_total_paise, 'INR', v_qty,
    'pending', p_preferred_method, COALESCE(p_inquiry_message, ''), COALESCE(p_is_encrypted, false),
    now() + interval '15 minutes', p_idempotency_key
  )
  RETURNING id INTO v_new_order_id;

  IF COALESCE(p_inquiry_message, '') <> '' THEN
    INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
    VALUES (v_new_order_id, p_buyer_id, p_inquiry_message, COALESCE(p_is_encrypted, false));
  END IF;

  RETURN QUERY SELECT v_new_order_id, v_listing.seller_id, v_total_amount, v_total_paise, 'INR'::text, false;
END;
$$;

-- ============ 3. COD / DIRECT ORDER CAPACITY ENFORCEMENT + AUTO-SHUTOFF ============
CREATE OR REPLACE FUNCTION public.enforce_order_insert_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.listings%ROWTYPE;
  v_price numeric(10,2);
  v_seller_id uuid;
  v_startup_id uuid;
  v_remaining integer;
  v_is_privileged boolean := (
    COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR public.is_super_admin()
  );
BEGIN
  -- If service_role already ran reserve_and_create_order, skip duplicate decrement
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF NOT v_is_privileged OR NEW.buyer_id IS NULL THEN
    NEW.buyer_id := auth.uid();
  END IF;

  IF NOT v_is_privileged THEN
    NEW.status := 'pending';
    NEW.payment_status := 'unpaid';
    NEW.payment_ref := NULL;
    NEW.currency := 'INR';
    NEW.accepted_at := NULL;
    NEW.delivered_at := NULL;
    NEW.is_delayed := false;
    NEW.delayed_until := NULL;
    NEW.delay_reason := NULL;
    NEW.delay_count := 0;
    NEW.cancelled_by := NULL;
    NEW.cancellation_reason := NULL;
    NEW.cancelled_at := NULL;
  ELSE
    NEW.status := COALESCE(NEW.status, 'pending');
    NEW.payment_status := COALESCE(NEW.payment_status, 'unpaid');
    NEW.currency := COALESCE(NEW.currency, 'INR');
  END IF;
  NEW.quantity := GREATEST(COALESCE(NEW.quantity, 1), 1);

  IF NEW.package_id IS NOT NULL THEN
    SELECT sp.price, sp.listing_id INTO v_price, NEW.listing_id
    FROM public.service_packages sp
    WHERE sp.id = NEW.package_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid package_id';
    END IF;
  END IF;

  IF NEW.listing_id IS NOT NULL THEN
    SELECT * INTO v_listing
    FROM public.listings
    WHERE id = NEW.listing_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invalid listing_id';
    END IF;

    IF NOT v_listing.accepting_orders
       OR v_listing.status IN ('paused', 'draft', 'sold')
       OR v_listing.transaction_status IN ('out_of_stock', 'sold') THEN
      RAISE EXCEPTION 'This listing is currently out of stock or not accepting new orders';
    END IF;

    IF v_listing.track_capacity THEN
      v_remaining := v_listing.quantity - v_listing.reserved_quantity;
      IF v_remaining < NEW.quantity THEN
        RAISE EXCEPTION 'Sold out — no slots remaining for this listing';
      END IF;

      -- Decrement available quantity for direct COD order & auto-shutoff at 0
      UPDATE public.listings
      SET quantity = GREATEST(quantity - NEW.quantity, 0),
          accepting_orders = CASE WHEN (quantity - NEW.quantity - reserved_quantity) <= 0 THEN false ELSE accepting_orders END,
          transaction_status = CASE WHEN (quantity - NEW.quantity - reserved_quantity) <= 0 THEN 'out_of_stock' ELSE transaction_status END,
          auto_closed_out_of_stock = CASE WHEN (quantity - NEW.quantity - reserved_quantity) <= 0 THEN true ELSE auto_closed_out_of_stock END
      WHERE id = v_listing.id;

      IF (v_listing.quantity - NEW.quantity - v_listing.reserved_quantity) <= 0 THEN
        INSERT INTO public.notifications (user_id, type, title, description, link)
        VALUES (
          v_listing.seller_id,
          'order',
          'Listing Automatically Marked Out of Stock',
          format('"%s" has reached 0 remaining slots and was automatically closed to prevent overselling.', v_listing.title),
          '/dashboard'
        );
      END IF;
    END IF;

    IF NOT v_is_privileged OR COALESCE(NEW.amount, 0) = 0 THEN
      NEW.amount := COALESCE(v_price, v_listing.base_price) * NEW.quantity;
    END IF;
    NEW.seller_id := v_listing.seller_id;
    NEW.startup_id := COALESCE(NEW.startup_id, v_listing.startup_id);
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
  RETURN NEW;
END;
$$;

-- ============ 4. COMMIT CAPTURE, RELEASE FAILURE & CANCELLATION FOR BOTH PRODUCTS & SERVICES ============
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
      accepted_at = COALESCE(accepted_at, now()),
      reservation_expires_at = NULL
  WHERE id = v_order.id;

  -- Commit reserved slots/stock for BOTH products AND capacity-tracked services
  IF v_order.listing_id IS NOT NULL THEN
    SELECT * INTO v_listing
    FROM public.listings
    WHERE id = v_order.listing_id
    FOR UPDATE;

    IF FOUND AND v_listing.track_capacity THEN
      v_new_qty := GREATEST(v_listing.quantity - COALESCE(v_order.quantity, 1), 0);
      v_new_reserved := GREATEST(v_listing.reserved_quantity - COALESCE(v_order.quantity, 1), 0);
      UPDATE public.listings
      SET quantity = v_new_qty,
          reserved_quantity = v_new_reserved,
          accepting_orders = CASE WHEN (v_new_qty - v_new_reserved) <= 0 THEN false ELSE accepting_orders END,
          transaction_status = CASE
            WHEN v_new_qty = 0 AND v_listing.type = 'product' THEN 'sold'
            WHEN (v_new_qty - v_new_reserved) <= 0 THEN 'out_of_stock'
            ELSE transaction_status
          END,
          auto_closed_out_of_stock = CASE WHEN (v_new_qty - v_new_reserved) <= 0 THEN true ELSE auto_closed_out_of_stock END
      WHERE id = v_listing.id;
    END IF;
  END IF;

  RETURN QUERY SELECT v_order.id, false;
END;
$$;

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
  v_listing public.listings%ROWTYPE;
  v_new_reserved integer;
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

    -- Release reserved slot immediately & auto-reopen ONLY if system auto-closed
    IF v_order.listing_id IS NOT NULL AND v_order.reservation_expires_at IS NOT NULL THEN
      SELECT * INTO v_listing
      FROM public.listings
      WHERE id = v_order.listing_id
      FOR UPDATE;

      IF FOUND AND v_listing.track_capacity THEN
        v_new_reserved := GREATEST(v_listing.reserved_quantity - COALESCE(v_order.quantity, 1), 0);
        UPDATE public.listings
        SET reserved_quantity = v_new_reserved,
            accepting_orders = CASE
              WHEN auto_closed_out_of_stock AND (quantity - v_new_reserved) > 0 THEN true
              ELSE accepting_orders
            END,
            transaction_status = CASE
              WHEN auto_closed_out_of_stock AND (quantity - v_new_reserved) > 0 THEN 'available'
              ELSE transaction_status
            END,
            auto_closed_out_of_stock = CASE
              WHEN auto_closed_out_of_stock AND (quantity - v_new_reserved) > 0 THEN false
              ELSE auto_closed_out_of_stock
            END
        WHERE id = v_listing.id;
      END IF;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.commit_order_cancellation(
  p_order_id uuid,
  p_actor_role text,
  p_reason text,
  p_apology_note text,
  p_refund_id text DEFAULT NULL,
  p_refund_status text DEFAULT 'none'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_listing public.listings%ROWTYPE;
  v_actor_id uuid;
  v_recipient_id uuid;
  v_new_qty integer;
  v_new_reserved integer;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.status = 'cancelled' THEN
    RETURN;
  END IF;

  v_actor_id := CASE WHEN p_actor_role = 'buyer' THEN v_order.buyer_id ELSE v_order.seller_id END;
  v_recipient_id := CASE WHEN p_actor_role = 'buyer' THEN v_order.seller_id ELSE v_order.buyer_id END;

  -- Restore capacity for BOTH products AND capacity-tracked services
  IF v_order.listing_id IS NOT NULL THEN
    SELECT * INTO v_listing
    FROM public.listings
    WHERE id = v_order.listing_id
    FOR UPDATE;

    IF FOUND AND v_listing.track_capacity THEN
      IF v_order.payment_status = 'paid' OR (v_order.payment_status = 'unpaid' AND v_order.reservation_expires_at IS NULL) THEN
        v_new_qty := v_listing.quantity + COALESCE(v_order.quantity, 1);
        v_new_reserved := v_listing.reserved_quantity;
      ELSE
        v_new_qty := v_listing.quantity;
        v_new_reserved := GREATEST(v_listing.reserved_quantity - COALESCE(v_order.quantity, 1), 0);
      END IF;

      UPDATE public.listings
      SET quantity = v_new_qty,
          reserved_quantity = v_new_reserved,
          -- Auto-reopen ONLY if system auto-closed it (never override manual seller shutoff!)
          accepting_orders = CASE
            WHEN auto_closed_out_of_stock AND (v_new_qty - v_new_reserved) > 0 THEN true
            ELSE accepting_orders
          END,
          transaction_status = CASE
            WHEN auto_closed_out_of_stock AND (v_new_qty - v_new_reserved) > 0 THEN 'available'
            WHEN transaction_status = 'sold' AND v_new_qty > 0 THEN 'available'
            ELSE transaction_status
          END,
          auto_closed_out_of_stock = CASE
            WHEN auto_closed_out_of_stock AND (v_new_qty - v_new_reserved) > 0 THEN false
            ELSE auto_closed_out_of_stock
          END
      WHERE id = v_listing.id;
    END IF;
  END IF;

  UPDATE public.orders
  SET status = 'cancelled',
      cancelled_by = p_actor_role,
      cancellation_reason = trim(p_reason),
      cancelled_at = now(),
      reservation_expires_at = NULL,
      payment_status = CASE
        WHEN p_refund_status = 'refunded' THEN 'refunded'
        WHEN p_refund_status = 'refund_pending' THEN 'refund_pending'
        ELSE payment_status
      END
  WHERE id = v_order.id;

  IF p_refund_status = 'refunded' THEN
    UPDATE public.payment_records
    SET status = 'refunded',
        refund_id = p_refund_id,
        refunded_at = now(),
        refund_reason = trim(p_reason)
    WHERE order_id = v_order.id AND status = 'captured';
  END IF;

  INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
  VALUES (v_order.id, v_actor_id, p_apology_note, false);

  INSERT INTO public.notifications (user_id, type, title, description, actor_id, link)
  VALUES (
    v_recipient_id,
    'order',
    CASE WHEN p_actor_role = 'seller' THEN 'Order Cancelled & Apology' ELSE 'Order Cancelled by Buyer' END,
    p_apology_note,
    v_actor_id,
    '/orders/' || v_order.id::text
  );
END;
$$;

-- ============ 5. MANUAL SELLER TOGGLE + RESTOCK / CAPACITY RPCs ============
CREATE OR REPLACE FUNCTION public.toggle_listing_availability(
  p_listing_id uuid,
  p_accepting_orders boolean
)
RETURNS TABLE (
  listing_id uuid,
  accepting_orders boolean,
  transaction_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_listing public.listings%ROWTYPE;
BEGIN
  SELECT * INTO v_listing
  FROM public.listings l
  WHERE l.id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.seller_id <> auth.uid() AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: only the listing owner can change availability';
  END IF;

  IF p_accepting_orders AND v_listing.track_capacity AND (v_listing.quantity - v_listing.reserved_quantity) <= 0 THEN
    RAISE EXCEPTION 'Cannot mark In Stock with 0 available slots. Please increase quantity/capacity first.';
  END IF;

  UPDATE public.listings l
  SET accepting_orders = p_accepting_orders,
      auto_closed_out_of_stock = false, -- Manual seller action overrides auto-closed state
      transaction_status = CASE
        WHEN NOT p_accepting_orders THEN 'out_of_stock'
        WHEN l.transaction_status IN ('out_of_stock', 'sold') THEN 'available'
        ELSE l.transaction_status
      END
  WHERE l.id = v_listing.id
  RETURNING l.id, l.accepting_orders, l.transaction_status
  INTO listing_id, accepting_orders, transaction_status;

  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_listing_capacity(
  p_listing_id uuid,
  p_new_quantity integer,
  p_track_capacity boolean DEFAULT true
)
RETURNS TABLE (
  listing_id uuid,
  quantity integer,
  reserved_quantity integer,
  accepting_orders boolean,
  transaction_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_listing public.listings%ROWTYPE;
  v_available integer;
BEGIN
  IF p_new_quantity < 0 THEN
    RAISE EXCEPTION 'Quantity / capacity cannot be negative';
  END IF;

  SELECT * INTO v_listing
  FROM public.listings l
  WHERE l.id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_listing.seller_id <> auth.uid() AND NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Forbidden: only the listing owner can update capacity';
  END IF;

  v_available := p_new_quantity - v_listing.reserved_quantity;

  UPDATE public.listings l
  SET quantity = p_new_quantity,
      track_capacity = p_track_capacity,
      accepting_orders = CASE
        WHEN p_track_capacity AND v_available <= 0 THEN false
        WHEN v_listing.auto_closed_out_of_stock AND (NOT p_track_capacity OR v_available > 0) THEN true
        ELSE l.accepting_orders
      END,
      transaction_status = CASE
        WHEN p_track_capacity AND v_available <= 0 THEN 'out_of_stock'
        WHEN v_listing.auto_closed_out_of_stock AND (NOT p_track_capacity OR v_available > 0) THEN 'available'
        ELSE l.transaction_status
      END,
      auto_closed_out_of_stock = CASE
        WHEN p_track_capacity AND v_available <= 0 THEN true
        ELSE false
      END
  WHERE l.id = v_listing.id
  RETURNING l.id, l.quantity, l.reserved_quantity, l.accepting_orders, l.transaction_status
  INTO listing_id, quantity, reserved_quantity, accepting_orders, transaction_status;

  RETURN NEXT;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_listing_capacity(uuid, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_listing_capacity(uuid, integer, boolean) TO authenticated;
