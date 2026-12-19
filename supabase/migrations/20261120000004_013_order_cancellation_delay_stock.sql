-- ============================================================================
-- AMPLOFY MIGRATION: 013_order_cancellation_delay_stock.sql
-- 1. Seller Out-of-Stock / Accepting-Orders toggle on listings (server-enforced)
-- 2. Order acceptance timestamp, delay tracking, cancellation & refund fields
-- 3. Strict server-enforced time windows:
--    - Buyer can cancel within 5 minutes of ordering (created_at + 5 min)
--    - Seller can delay or cancel within 5 hours of accepting/paid (accepted_at + 5 hours)
--    - After 5 hours, seller MUST fulfill and deliver the order
-- 4. Atomic row-locked RPCs for delay, cancellation + refund, and stock toggle
-- ============================================================================

-- ============ 1. LISTINGS AVAILABILITY & OUT-OF-STOCK ============
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'accepting_orders'
  ) THEN
    ALTER TABLE public.listings ADD COLUMN accepting_orders boolean NOT NULL DEFAULT true;
  END IF;
END $$;

ALTER TABLE public.listings DROP CONSTRAINT IF EXISTS listings_transaction_status_check;
ALTER TABLE public.listings ADD CONSTRAINT listings_transaction_status_check
  CHECK (transaction_status IN ('available', 'pending', 'sold', 'out_of_stock'));

-- ============ 2. ORDERS LIFECYCLE, DELAY & CANCELLATION COLUMNS ============
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'accepted_at') THEN
    ALTER TABLE public.orders ADD COLUMN accepted_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivered_at') THEN
    ALTER TABLE public.orders ADD COLUMN delivered_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'is_delayed') THEN
    ALTER TABLE public.orders ADD COLUMN is_delayed boolean NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delayed_until') THEN
    ALTER TABLE public.orders ADD COLUMN delayed_until timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delay_reason') THEN
    ALTER TABLE public.orders ADD COLUMN delay_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delay_count') THEN
    ALTER TABLE public.orders ADD COLUMN delay_count integer NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'cancelled_by') THEN
    ALTER TABLE public.orders ADD COLUMN cancelled_by text CHECK (cancelled_by IN ('buyer', 'seller', 'system'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'cancellation_reason') THEN
    ALTER TABLE public.orders ADD COLUMN cancellation_reason text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'cancelled_at') THEN
    ALTER TABLE public.orders ADD COLUMN cancelled_at timestamptz;
  END IF;
END $$;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_payment_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_payment_status_check
  CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refund_pending', 'refunded'));

-- ============ 3. PAYMENT RECORDS REFUND AUDIT COLUMNS ============
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payment_records' AND column_name = 'refund_id') THEN
    ALTER TABLE public.payment_records ADD COLUMN refund_id text UNIQUE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payment_records' AND column_name = 'refunded_at') THEN
    ALTER TABLE public.payment_records ADD COLUMN refunded_at timestamptz;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payment_records' AND column_name = 'refund_reason') THEN
    ALTER TABLE public.payment_records ADD COLUMN refund_reason text;
  END IF;
END $$;

-- ============ 4. ENFORCE OUT-OF-STOCK ON CLIENT INSERTS & PROTECTION TRIGGER ============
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
  v_listing_status text;
  v_tx_status text;
  v_accepting boolean;
  v_is_privileged boolean := (
    COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    OR public.is_super_admin()
  );
BEGIN
  IF NOT v_is_privileged OR NEW.buyer_id IS NULL THEN
    NEW.buyer_id := auth.uid();
  END IF;

  IF NOT v_is_privileged OR NEW.seller_id IS NULL THEN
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
      SELECT sp.price, l.seller_id, l.startup_id, l.status, l.transaction_status, l.accepting_orders
      INTO v_price, v_seller_id, v_startup_id, v_listing_status, v_tx_status, v_accepting
      FROM public.service_packages sp
      JOIN public.listings l ON l.id = sp.listing_id
      WHERE sp.id = NEW.package_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid package_id';
      END IF;
      IF NOT v_accepting OR v_listing_status IN ('paused', 'draft', 'sold') OR v_tx_status IN ('out_of_stock', 'sold') THEN
        RAISE EXCEPTION 'This service is currently out of stock or not accepting new orders';
      END IF;
      IF NOT v_is_privileged OR COALESCE(NEW.amount, 0) = 0 THEN
        NEW.amount := v_price * NEW.quantity;
      END IF;
      NEW.seller_id := v_seller_id;
      NEW.startup_id := COALESCE(NEW.startup_id, v_startup_id);
    ELSIF NEW.listing_id IS NOT NULL THEN
      SELECT l.base_price, l.seller_id, l.startup_id, l.status, l.transaction_status, l.accepting_orders
      INTO v_price, v_seller_id, v_startup_id, v_listing_status, v_tx_status, v_accepting
      FROM public.listings l
      WHERE l.id = NEW.listing_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid listing_id';
      END IF;
      IF NOT v_accepting OR v_listing_status IN ('paused', 'draft', 'sold') OR v_tx_status IN ('out_of_stock', 'sold') THEN
        RAISE EXCEPTION 'This listing is currently out of stock or not accepting new orders';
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

-- Enforce immutable audit/delay/cancel fields and direct-UPDATE window guards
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
       OR NEW.is_delayed IS DISTINCT FROM OLD.is_delayed
       OR NEW.delayed_until IS DISTINCT FROM OLD.delayed_until
       OR NEW.delay_reason IS DISTINCT FROM OLD.delay_reason
       OR NEW.delay_count IS DISTINCT FROM OLD.delay_count
       OR NEW.cancelled_by IS DISTINCT FROM OLD.cancelled_by
       OR NEW.cancellation_reason IS DISTINCT FROM OLD.cancellation_reason
       OR NEW.cancelled_at IS DISTINCT FROM OLD.cancelled_at THEN
      RAISE EXCEPTION 'Protected order payment, lifecycle, or ownership fields cannot be modified directly from client';
    END IF;

    IF v_uid = OLD.buyer_id THEN
      IF NEW.amount IS DISTINCT FROM OLD.amount
         OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
         OR NEW.quantity IS DISTINCT FROM OLD.quantity THEN
        RAISE EXCEPTION 'Buyer cannot modify order pricing or quantity';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status = 'cancelled' THEN
          IF OLD.payment_status = 'paid' THEN
            RAISE EXCEPTION 'Paid orders must be cancelled through the cancel-order endpoint to process refund';
          END IF;
          IF OLD.status IN ('delivered', 'completed', 'reviewed', 'cancelled') THEN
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
          IF OLD.status IN ('delivered', 'completed', 'reviewed', 'cancelled') THEN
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

-- ============ 5. UPDATE RESERVE & CAPTURE RPCs ============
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

  SELECT * INTO v_listing
  FROM public.listings
  WHERE id = v_target_listing_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF NOT v_listing.accepting_orders
     OR v_listing.status IN ('paused', 'draft', 'sold')
     OR v_listing.transaction_status IN ('out_of_stock', 'sold') THEN
    RAISE EXCEPTION 'This item is currently out of stock or not accepting new orders';
  END IF;

  IF v_listing.seller_id = p_buyer_id AND NOT p_is_super_admin THEN
    RAISE EXCEPTION 'You cannot purchase your own listing';
  END IF;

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

    IF (v_listing.quantity - v_listing.reserved_quantity) < v_qty THEN
      RAISE EXCEPTION 'Item is currently out of stock or reserved by another buyer';
    END IF;

    UPDATE public.listings
    SET reserved_quantity = reserved_quantity + v_qty
    WHERE id = v_listing.id;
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

-- Stamp accepted_at when payment is captured and order moves to in_progress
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

-- ============ 6. SELLER DELAY, ORDER CANCELLATION + REFUND, AND STOCK TOGGLE RPCs ============

-- Seller delays an accepted/paid order within 5 hours of acceptance & sends formal apology
CREATE OR REPLACE FUNCTION public.seller_delay_order(
  p_order_id uuid,
  p_seller_id uuid,
  p_new_delivery_at timestamptz,
  p_reason text,
  p_apology_note text,
  p_is_super_admin boolean DEFAULT false
)
RETURNS TABLE (
  order_id uuid,
  buyer_id uuid,
  delayed_until timestamptz,
  delay_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_order public.orders%ROWTYPE;
  v_anchor timestamptz;
BEGIN
  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.seller_id <> p_seller_id AND NOT p_is_super_admin THEN
    RAISE EXCEPTION 'Forbidden: only the order seller can delay delivery';
  END IF;

  IF v_order.status IN ('delivered', 'completed', 'reviewed', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot delay an order that is already %', v_order.status;
  END IF;

  IF v_order.accepted_at IS NULL AND v_order.status NOT IN ('accepted', 'in_progress') THEN
    RAISE EXCEPTION 'Order must be accepted or paid before it can be delayed';
  END IF;

  v_anchor := COALESCE(v_order.accepted_at, v_order.created_at);
  IF now() > v_anchor + interval '5 hours' THEN
    RAISE EXCEPTION 'Seller 5-hour delay/cancellation window has expired. This order must now be delivered as committed.';
  END IF;

  IF p_new_delivery_at <= now() THEN
    RAISE EXCEPTION 'Revised delivery date must be in the future';
  END IF;

  IF length(trim(COALESCE(p_reason, ''))) < 10 THEN
    RAISE EXCEPTION 'Please provide a clear, professional reason (at least 10 characters)';
  END IF;

  UPDATE public.orders o
  SET is_delayed = true,
      delayed_until = p_new_delivery_at,
      delay_reason = trim(p_reason),
      delay_count = COALESCE(o.delay_count, 0) + 1
  WHERE o.id = v_order.id
  RETURNING o.delayed_until, o.delay_count
  INTO delayed_until, delay_count;

  INSERT INTO public.order_notes (order_id, author_id, body, is_encrypted)
  VALUES (v_order.id, v_order.seller_id, p_apology_note, false);

  INSERT INTO public.notifications (user_id, type, title, description, actor_id, link)
  VALUES (
    v_order.buyer_id,
    'order',
    'Order Delivery Update & Apology',
    p_apology_note,
    v_order.seller_id,
    '/orders/' || v_order.id::text
  );

  order_id := v_order.id;
  buyer_id := v_order.buyer_id;
  RETURN NEXT;
END;
$$;

-- Validates cancellation window (5 min for buyer, 5 hours for seller) under row lock
CREATE OR REPLACE FUNCTION public.prepare_order_cancellation(
  p_order_id uuid,
  p_actor_id uuid,
  p_reason text,
  p_is_super_admin boolean DEFAULT false
)
RETURNS TABLE (
  order_id uuid,
  actor_role text,
  buyer_id uuid,
  seller_id uuid,
  needs_refund boolean,
  gateway_provider text,
  gateway_payment_id text,
  amount_paise bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_order public.orders%ROWTYPE;
  v_pr public.payment_records%ROWTYPE;
  v_role text;
  v_anchor timestamptz;
BEGIN
  SELECT * INTO v_order
  FROM public.orders o
  WHERE o.id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.status IN ('delivered', 'completed', 'reviewed', 'cancelled') THEN
    RAISE EXCEPTION 'Order cannot be cancelled because it is already %', v_order.status;
  END IF;

  IF length(trim(COALESCE(p_reason, ''))) < 5 THEN
    RAISE EXCEPTION 'Please provide a brief cancellation reason';
  END IF;

  IF p_actor_id = v_order.buyer_id THEN
    v_role := 'buyer';
    IF now() > v_order.created_at + interval '5 minutes' THEN
      RAISE EXCEPTION 'Buyer 5-minute cancellation window has expired';
    END IF;
  ELSIF p_actor_id = v_order.seller_id OR p_is_super_admin THEN
    v_role := 'seller';
    IF v_order.accepted_at IS NOT NULL OR v_order.status IN ('accepted', 'in_progress') THEN
      v_anchor := COALESCE(v_order.accepted_at, v_order.created_at);
      IF now() > v_anchor + interval '5 hours' THEN
        RAISE EXCEPTION 'Seller 5-hour cancellation window has expired. Order must be fulfilled and delivered.';
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'Forbidden: only the buyer or seller can cancel this order';
  END IF;

  SELECT * INTO v_pr
  FROM public.payment_records pr
  WHERE pr.order_id = v_order.id
    AND pr.status = 'captured'
  ORDER BY pr.created_at DESC
  LIMIT 1
  FOR UPDATE;

  order_id := v_order.id;
  actor_role := v_role;
  buyer_id := v_order.buyer_id;
  seller_id := v_order.seller_id;
  needs_refund := (v_order.payment_status = 'paid' AND FOUND AND v_pr.gateway_payment_id IS NOT NULL);
  gateway_provider := v_pr.gateway_provider;
  gateway_payment_id := v_pr.gateway_payment_id;
  amount_paise := COALESCE(v_pr.amount_paise, v_order.amount_paise);
  RETURN NEXT;
END;
$$;

-- Commits cancellation, restores inventory, records refund & dispatches formal apology
CREATE OR REPLACE FUNCTION public.commit_order_cancellation(
  p_order_id uuid,
  p_actor_role text,
  p_reason text,
  p_apology_note text,
  p_refund_id text DEFAULT NULL,
  p_refund_status text DEFAULT 'none' -- 'none' | 'refunded' | 'refund_pending'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_actor_id uuid;
  v_recipient_id uuid;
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

  -- Restore stock if paid physical item, or release pending reservation
  IF v_order.listing_id IS NOT NULL THEN
    IF v_order.payment_status = 'paid' THEN
      UPDATE public.listings
      SET quantity = quantity + COALESCE(v_order.quantity, 1),
          transaction_status = CASE WHEN transaction_status = 'sold' THEN 'available' ELSE transaction_status END
      WHERE id = v_order.listing_id AND type = 'product';
    ELSIF v_order.reservation_expires_at IS NOT NULL THEN
      UPDATE public.listings
      SET reserved_quantity = GREATEST(reserved_quantity - COALESCE(v_order.quantity, 1), 0)
      WHERE id = v_order.listing_id AND type = 'product';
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

-- Seller Out-of-Stock / Accepting-Orders Toggle (authenticated RPC scoped to seller)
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

  UPDATE public.listings l
  SET accepting_orders = p_accepting_orders,
      transaction_status = CASE
        WHEN NOT p_accepting_orders THEN 'out_of_stock'
        WHEN l.transaction_status = 'out_of_stock' THEN 'available'
        ELSE l.transaction_status
      END
  WHERE l.id = v_listing.id
  RETURNING l.id, l.accepting_orders, l.transaction_status
  INTO listing_id, accepting_orders, transaction_status;

  RETURN NEXT;
END;
$$;

-- Lock down privileged RPCs strictly to service_role; grant toggle_listing_availability to authenticated
REVOKE EXECUTE ON FUNCTION public.seller_delay_order(uuid, uuid, timestamptz, text, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prepare_order_cancellation(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.commit_order_cancellation(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.toggle_listing_availability(uuid, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.seller_delay_order(uuid, uuid, timestamptz, text, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.prepare_order_cancellation(uuid, uuid, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.commit_order_cancellation(uuid, text, text, text, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.toggle_listing_availability(uuid, boolean) TO authenticated;
