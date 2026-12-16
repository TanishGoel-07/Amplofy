-- ============================================================================
-- AMPLOFY MIGRATION: 015_anti_hoarding_cron_disputes_ledger_receipts.sql
-- 1. Anti-hoarding cap (max 3 active unpaid reservations per buyer)
-- 2. Background sweep RPCs + pg_cron schedules:
--    - 1-minute sweep of expired 15-min unpaid reservations + auto-reopen
--    - Hourly auto-completion of delivered orders after 5 days without dispute
-- 3. Disputes & SLA resolution (disputed status, disputes table, escrow freeze)
-- 4. Seller Escrow Settlement Ledger & Payouts tables (auto-populated on capture)
-- 5. Unique Receipt / Invoice numbers (AMP-YYYYMMDD-XXXXXX) on paid orders
-- ============================================================================

-- ============ 1. ORDERS: DISPUTES, SLA DEADLINE & RECEIPT NUMBER ============
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN (
    'pending', 'inquiry', 'quote_sent', 'accepted', 'in_progress',
    'delivered', 'completed', 'reviewed', 'cancelled', 'disputed'
  ));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'expected_delivery_at') THEN
    ALTER TABLE public.orders ADD COLUMN expected_delivery_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'disputed_at') THEN
    ALTER TABLE public.orders ADD COLUMN disputed_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'dispute_reason') THEN
    ALTER TABLE public.orders ADD COLUMN dispute_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'dispute_status') THEN
    ALTER TABLE public.orders ADD COLUMN dispute_status text
      CHECK (dispute_status IN ('open', 'resolved_refund', 'resolved_release', 'dismissed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'receipt_number') THEN
    ALTER TABLE public.orders ADD COLUMN receipt_number text UNIQUE;
  END IF;
END $$;

-- ============ 2. DISPUTES TABLE ============
CREATE TABLE IF NOT EXISTS public.disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opened_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  evidence_urls text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'resolved_refund', 'resolved_release', 'dismissed')),
  resolution_note text,
  resolved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_disputes_status ON public.disputes(status);
CREATE INDEX IF NOT EXISTS idx_disputes_buyer ON public.disputes(buyer_id);
CREATE INDEX IF NOT EXISTS idx_disputes_seller ON public.disputes(seller_id);

ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "disputes_select_participants" ON public.disputes;
CREATE POLICY "disputes_select_participants"
  ON public.disputes FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR seller_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "super_admin_all_disputes" ON public.disputes;
CREATE POLICY "super_admin_all_disputes"
  ON public.disputes FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP TRIGGER IF EXISTS disputes_updated_at ON public.disputes;
CREATE TRIGGER disputes_updated_at BEFORE UPDATE ON public.disputes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============ 3. SELLER PAYOUTS & ESCROW SETTLEMENT LEDGER ============
CREATE TABLE IF NOT EXISTS public.seller_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  currency text NOT NULL DEFAULT 'INR',
  payout_method text NOT NULL DEFAULT 'bank_transfer',
  payout_destination jsonb NOT NULL DEFAULT '{}'::jsonb,
  gateway_payout_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'processed', 'failed')),
  failure_reason text,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seller_payouts_seller ON public.seller_payouts(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_seller_payouts_status ON public.seller_payouts(status);

ALTER TABLE public.seller_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seller_payouts_select_own" ON public.seller_payouts;
CREATE POLICY "seller_payouts_select_own"
  ON public.seller_payouts FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "super_admin_all_seller_payouts" ON public.seller_payouts;
CREATE POLICY "super_admin_all_seller_payouts"
  ON public.seller_payouts FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP TRIGGER IF EXISTS seller_payouts_updated_at ON public.seller_payouts;
CREATE TRIGGER seller_payouts_updated_at BEFORE UPDATE ON public.seller_payouts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.seller_ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  payment_record_id uuid REFERENCES public.payment_records(id) ON DELETE SET NULL,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  gross_amount_paise bigint NOT NULL CHECK (gross_amount_paise >= 0),
  platform_fee_bps integer NOT NULL DEFAULT 0 CHECK (platform_fee_bps >= 0 AND platform_fee_bps <= 5000),
  platform_fee_paise bigint NOT NULL DEFAULT 0 CHECK (platform_fee_paise >= 0),
  net_amount_paise bigint NOT NULL CHECK (net_amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'escrow_held'
    CHECK (status IN ('escrow_held', 'held_dispute', 'available', 'payout_requested', 'paid_out', 'reversed')),
  available_at timestamptz,
  payout_id uuid REFERENCES public.seller_payouts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_seller_ledger_seller_status ON public.seller_ledger_entries(seller_id, status);
CREATE INDEX IF NOT EXISTS idx_seller_ledger_created ON public.seller_ledger_entries(seller_id, created_at DESC);

ALTER TABLE public.seller_ledger_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "seller_ledger_select_own" ON public.seller_ledger_entries;
CREATE POLICY "seller_ledger_select_own"
  ON public.seller_ledger_entries FOR SELECT TO authenticated
  USING (seller_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "super_admin_all_seller_ledger" ON public.seller_ledger_entries;
CREATE POLICY "super_admin_all_seller_ledger"
  ON public.seller_ledger_entries FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP TRIGGER IF EXISTS seller_ledger_updated_at ON public.seller_ledger_entries;
CREATE TRIGGER seller_ledger_updated_at BEFORE UPDATE ON public.seller_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Release escrow automatically when an order transitions to 'completed'
CREATE OR REPLACE FUNCTION public.release_escrow_on_order_complete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    UPDATE public.seller_ledger_entries
    SET status = 'available',
        available_at = COALESCE(available_at, now())
    WHERE order_id = NEW.id
      AND status = 'escrow_held';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_release_escrow_on_complete ON public.orders;
CREATE TRIGGER orders_release_escrow_on_complete
  AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.release_escrow_on_order_complete();

-- Helper to generate human-readable receipt numbers (AMP-YYYYMMDD-XXXXXX)
CREATE OR REPLACE FUNCTION public.generate_receipt_number(p_order_id uuid)
RETURNS text
LANGUAGE sql
VOLATILE
AS $$
  SELECT 'AMP-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMMDD') || '-' || upper(substring(replace(p_order_id::text, '-', '') FROM 1 FOR 6));
$$;

-- Protect dispute/receipt/expected_delivery columns from client tampering
CREATE OR REPLACE FUNCTION public.protect_order_payment_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_days integer := 3;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_super_admin() THEN

    IF NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
       OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
       OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
       OR NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.startup_id IS DISTINCT FROM OLD.startup_id
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
       OR NEW.delivered_at IS DISTINCT FROM OLD.delivered_at
       OR NEW.expected_delivery_at IS DISTINCT FROM OLD.expected_delivery_at
       OR NEW.is_delayed IS DISTINCT FROM OLD.is_delayed
       OR NEW.delayed_until IS DISTINCT FROM OLD.delayed_until
       OR NEW.delay_reason IS DISTINCT FROM OLD.delay_reason
       OR NEW.delay_count IS DISTINCT FROM OLD.delay_count
       OR NEW.cancelled_by IS DISTINCT FROM OLD.cancelled_by
       OR NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason
       OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at
       OR NEW.disputed_at IS DISTINCT FROM OLD.disputed_at
       OR NEW.dispute_reason IS DISTINCT FROM OLD.dispute_reason
       OR NEW.dispute_status IS DISTINCT FROM OLD.dispute_status
       OR NEW.receipt_number IS DISTINCT FROM OLD.receipt_number THEN
      RAISE EXCEPTION 'Protected order payment, lifecycle, dispute, or ownership fields cannot be modified directly from client';
    END IF;

    IF v_uid = OLD.buyer_id THEN
      IF NEW.amount IS DISTINCT FROM OLD.amount
         OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
         OR NEW.quantity IS DISTINCT FROM OLD.quantity THEN
        RAISE EXCEPTION 'Buyer cannot modify order pricing or quantity';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status = 'disputed' THEN
          RAISE EXCEPTION 'Disputes must be opened through the open-dispute endpoint';
        ELSIF NEW.status = 'cancelled' THEN
          IF OLD.payment_status = 'paid' THEN
            RAISE EXCEPTION 'Paid orders must be cancelled through the cancel-order endpoint to process refund';
          END IF;
          IF OLD.status IN ('delivered', 'completed', 'reviewed', 'cancelled', 'disputed') THEN
            RAISE EXCEPTION 'Order cannot be cancelled in status %', OLD.status;
          END IF;
          IF now() > OLD.created_at + interval '5 minutes' THEN
            RAISE EXCEPTION 'Buyer 5-minute cancellation window has expired';
          END IF;
          NEW.cancelled_by := 'buyer';
          NEW.cancelled_at := now();
        ELSIF NOT (
          (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'delivered' AND NEW.status = 'completed')
          OR (OLD.status = 'delivered' AND NEW.status = 'in_progress')
          OR (OLD.status = 'completed' AND NEW.status = 'reviewed')
        ) THEN
          RAISE EXCEPTION 'Invalid buyer order status transition from % to %', OLD.status, NEW.status;
        END IF;
      END IF;

    ELSIF v_uid = OLD.seller_id THEN
      IF (NEW.amount IS DISTINCT FROM OLD.amount OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise) THEN
        IF OLD.payment_status <> 'unpaid' THEN
          RAISE EXCEPTION 'Order price cannot be changed after payment has been initiated or completed';
        END IF;
        NEW.amount_paise := ROUND(COALESCE(NEW.amount, 0) * 100)::bigint;
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status = 'cancelled' THEN
          IF OLD.payment_status = 'paid' THEN
            RAISE EXCEPTION 'Paid orders must be cancelled through the cancel-order endpoint to process refund';
          END IF;
          IF OLD.status IN ('delivered', 'completed', 'reviewed', 'cancelled', 'disputed') THEN
            RAISE EXCEPTION 'Order cannot be cancelled in status %', OLD.status;
          END IF;
          IF OLD.accepted_at IS NOT NULL AND now() > OLD.accepted_at + interval '5 hours' THEN
            RAISE EXCEPTION 'Seller 5-hour cancellation window has expired; order must be delivered';
          END IF;
          NEW.cancelled_by := 'seller';
          NEW.cancelled_at := now();
        ELSIF (
          (OLD.status IN ('pending', 'inquiry') AND NEW.status IN ('quote_sent', 'accepted', 'in_progress'))
          OR (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'accepted' AND NEW.status = 'in_progress')
          OR (OLD.status = 'in_progress' AND NEW.status = 'delivered')
        ) THEN
          IF NEW.status IN ('accepted', 'in_progress') AND OLD.accepted_at IS NULL THEN
            NEW.accepted_at := now();
            SELECT COALESCE(sp.delivery_days, l.delivery_days, 3) INTO v_days
            FROM public.listings l
            LEFT JOIN public.service_packages sp ON sp.id = OLD.package_id
            WHERE l.id = OLD.listing_id;
            NEW.expected_delivery_at := now() + make_interval(days => GREATEST(COALESCE(v_days, 3), 1));
          END IF;
          IF NEW.status = 'delivered' THEN
            NEW.delivered_at := now();
          END IF;
        ELSE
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

-- ============ 4. ANTI-HOARDING CAP IN reserve_and_create_order (MAX 3 UNPAID) ============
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
#variable_conflict use_column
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
  v_active_pending_count integer;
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

  -- Anti-hoarding guard: max 3 active unpaid reservations per buyer at once
  IF NOT p_is_super_admin AND p_existing_order_id IS NULL THEN
    SELECT COUNT(*) INTO v_active_pending_count
    FROM public.orders
    WHERE buyer_id = p_buyer_id
      AND payment_status = 'pending'
      AND reservation_expires_at IS NOT NULL
      AND reservation_expires_at > now();

    IF v_active_pending_count >= 3 THEN
      RAISE EXCEPTION 'Too many active unpaid checkouts (max 3). Please complete or wait for an existing checkout to expire before reserving another item.';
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

  SELECT * INTO v_listing
  FROM public.listings
  WHERE id = v_target_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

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

  IF v_listing.track_capacity THEN
    v_remaining := v_listing.quantity - v_listing.reserved_quantity;
    IF v_remaining < v_qty THEN
      RAISE EXCEPTION 'Sold out — only % slot(s) remaining and currently reserved by other buyers', GREATEST(v_remaining, 0);
    END IF;

    v_remaining := v_remaining - v_qty;

    UPDATE public.listings
    SET reserved_quantity = reserved_quantity + v_qty,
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

-- ============ 5. STAMP RECEIPT, SLA DEADLINE & ESCROW LEDGER ON CAPTURE ============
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
#variable_conflict use_column
DECLARE
  v_record public.payment_records%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_listing public.listings%ROWTYPE;
  v_delivery_days integer := 3;
  v_new_qty integer;
  v_new_reserved integer;
  v_receipt text;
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

  IF v_order.listing_id IS NOT NULL THEN
    SELECT COALESCE(sp.delivery_days, l.delivery_days, 3) INTO v_delivery_days
    FROM public.listings l
    LEFT JOIN public.service_packages sp ON sp.id = v_order.package_id
    WHERE l.id = v_order.listing_id;
  END IF;

  v_receipt := COALESCE(v_order.receipt_number, public.generate_receipt_number(v_order.id));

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
      receipt_number = v_receipt,
      status = CASE WHEN status IN ('pending', 'inquiry', 'accepted') THEN 'in_progress' ELSE status END,
      accepted_at = COALESCE(accepted_at, now()),
      expected_delivery_at = COALESCE(expected_delivery_at, now() + make_interval(days => GREATEST(COALESCE(v_delivery_days, 3), 1))),
      reservation_expires_at = NULL
  WHERE id = v_order.id;

  -- Record escrow-held seller settlement ledger entry (0 bps fee at launch, configurable)
  INSERT INTO public.seller_ledger_entries (
    order_id, payment_record_id, seller_id,
    gross_amount_paise, platform_fee_bps, platform_fee_paise, net_amount_paise,
    currency, status
  )
  VALUES (
    v_order.id, v_record.id, v_order.seller_id,
    v_record.amount_paise, 0, 0, v_record.amount_paise,
    v_record.currency, 'escrow_held'
  )
  ON CONFLICT (order_id) DO NOTHING;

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

-- Reverse escrow ledger entry when a paid order is cancelled & refunded
CREATE OR REPLACE FUNCTION public.reverse_escrow_on_order_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    UPDATE public.seller_ledger_entries
    SET status = 'reversed'
    WHERE order_id = NEW.id
      AND status IN ('escrow_held', 'held_dispute', 'available');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_reverse_escrow_on_cancel ON public.orders;
CREATE TRIGGER orders_reverse_escrow_on_cancel
  AFTER UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.reverse_escrow_on_order_cancel();

-- ============ 6. DISPUTE RPCs ============
CREATE OR REPLACE FUNCTION public.open_order_dispute(
  p_order_id uuid,
  p_actor_id uuid,
  p_reason text,
  p_is_super_admin boolean DEFAULT false
)
RETURNS TABLE (
  dispute_id uuid,
  order_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_order public.orders%ROWTYPE;
  v_deadline timestamptz;
  v_dispute_id uuid;
  v_note text;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.buyer_id <> p_actor_id AND NOT p_is_super_admin THEN
    RAISE EXCEPTION 'Forbidden: only the buyer can open a dispute on this order';
  END IF;

  IF v_order.status IN ('cancelled', 'completed', 'reviewed', 'disputed') THEN
    RAISE EXCEPTION 'Cannot open a dispute on an order in status %', v_order.status;
  END IF;

  IF length(trim(COALESCE(p_reason, ''))) < 10 THEN
    RAISE EXCEPTION 'Please describe the issue clearly (at least 10 characters)';
  END IF;

  -- Buyer can dispute either after delivery OR once the seller misses the committed deadline
  IF v_order.status <> 'delivered' THEN
    v_deadline := COALESCE(v_order.delayed_until, v_order.expected_delivery_at);
    IF v_deadline IS NOT NULL AND now() <= v_deadline AND NOT p_is_super_admin THEN
      RAISE EXCEPTION 'A non-delivery dispute can be opened after the committed delivery deadline (%).', v_deadline;
    END IF;
  END IF;

  INSERT INTO public.disputes (order_id, buyer_id, seller_id, opened_by, reason, status)
  VALUES (v_order.id, v_order.buyer_id, v_order.seller_id, p_actor_id, trim(p_reason), 'open')
  RETURNING id INTO v_dispute_id;

  UPDATE public.orders
  SET status = 'disputed',
      disputed_at = now(),
      dispute_reason = trim(p_reason),
      dispute_status = 'open'
  WHERE id = v_order.id;

  -- Freeze escrow settlement until dispute is resolved
  UPDATE public.seller_ledger_entries
  SET status = 'held_dispute'
  WHERE public.seller_ledger_entries.order_id = v_order.id
    AND status IN ('escrow_held', 'available');

  v_note := format('Formal Dispute Opened by Buyer: %s. Escrow settlement has been placed on hold pending review.', trim(p_reason));

  INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
  VALUES (v_order.id, p_actor_id, v_note, false);

  INSERT INTO public.notifications (user_id, type, title, description, actor_id, link)
  VALUES (
    v_order.seller_id,
    'order',
    'Order Dispute Opened — Escrow Held',
    v_note,
    p_actor_id,
    '/orders/' || v_order.id::text
  );

  dispute_id := v_dispute_id;
  order_id := v_order.id;
  RETURN NEXT;
END;
$$;

-- ============ 7. BACKGROUND CRON SWEEP FUNCTIONS + pg_cron REGISTRATION ============
CREATE OR REPLACE FUNCTION public.sweep_expired_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec record;
  v_total_released integer := 0;
  v_listing public.listings%ROWTYPE;
  v_new_reserved integer;
BEGIN
  FOR v_rec IN
    WITH expired_orders AS (
      UPDATE public.orders
      SET payment_status = 'failed',
          reservation_expires_at = NULL
      WHERE id IN (
        SELECT id FROM public.orders
        WHERE payment_status = 'pending'
          AND reservation_expires_at IS NOT NULL
          AND reservation_expires_at < now()
        FOR UPDATE SKIP LOCKED
      )
      RETURNING listing_id, quantity
    )
    SELECT listing_id, SUM(quantity)::integer AS released_qty
    FROM expired_orders
    WHERE listing_id IS NOT NULL
    GROUP BY listing_id
  LOOP
    SELECT * INTO v_listing
    FROM public.listings
    WHERE id = v_rec.listing_id
    FOR UPDATE;

    IF FOUND AND v_listing.track_capacity THEN
      v_new_reserved := GREATEST(v_listing.reserved_quantity - v_rec.released_qty, 0);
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
      v_total_released := v_total_released + v_rec.released_qty;
    END IF;
  END LOOP;

  RETURN v_total_released;
END;
$$;

-- Auto-complete delivered orders after 5 days if buyer hasn't disputed
CREATE OR REPLACE FUNCTION public.auto_complete_delivered_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order record;
  v_count integer := 0;
BEGIN
  FOR v_order IN
    SELECT id, buyer_id, seller_id
    FROM public.orders
    WHERE status = 'delivered'
      AND delivered_at IS NOT NULL
      AND delivered_at < now() - interval '5 days'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.orders
    SET status = 'completed'
    WHERE id = v_order.id;

    INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
    VALUES (
      v_order.id,
      v_order.seller_id,
      'Order automatically marked Completed after 5 days with no dispute. Escrow funds released to seller balance.',
      false
    );

    INSERT INTO public.notifications (user_id, type, title, description, link)
    VALUES (
      v_order.seller_id,
      'order',
      'Order Auto-Completed — Funds Available',
      'Order automatically completed after the 5-day buyer review window. Your earnings are now available in your seller ledger.',
      '/orders/' || v_order.id::text
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.open_order_dispute(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sweep_expired_reservations() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_complete_delivered_orders() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.open_order_dispute(uuid, uuid, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.sweep_expired_reservations() TO service_role;
GRANT EXECUTE ON FUNCTION public.auto_complete_delivered_orders() TO service_role;

-- Schedule pg_cron jobs if pg_cron extension is available on the Supabase instance
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'amplofy-sweep-expired-reservations';

    PERFORM cron.schedule(
      'amplofy-sweep-expired-reservations',
      '* * * * *',
      $cron$SELECT public.sweep_expired_reservations();$cron$
    );

    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'amplofy-auto-complete-delivered-orders';

    PERFORM cron.schedule(
      'amplofy-auto-complete-delivered-orders',
      '0 * * * *',
      $cron$SELECT public.auto_complete_delivered_orders();$cron$
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron scheduling skipped: %', SQLERRM;
END $$;
