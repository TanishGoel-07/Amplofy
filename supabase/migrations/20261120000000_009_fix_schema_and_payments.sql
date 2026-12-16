-- ============================================================================
-- AMPLOFY MIGRATION: 009_fix_schema_and_payments.sql
-- 1. Merge duplicate reviews table (002 vs 006) without dropping legacy tables
-- 2. Extend listings/quotes columns needed by orders & payments (keeps products/offers/favourite_products intact)
-- 3. Harden orders (nullable listing_id, amount_paise, currency, payment_status)
-- 4. Add payment_records & payment_webhook_events with idempotency & RLS
-- 5. Add missing updated_at triggers and composite indexes
-- 6. Fix storage & 008 RLS policy gaps
-- ============================================================================

-- ============ 1. MERGE DUPLICATE REVIEWS TABLE (002 vs 006) ============
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'order_id') THEN
    ALTER TABLE public.reviews ADD COLUMN order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'listing_id') THEN
    ALTER TABLE public.reviews ADD COLUMN listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'reviewee_id') THEN
    ALTER TABLE public.reviews ADD COLUMN reviewee_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'verified_transaction') THEN
    ALTER TABLE public.reviews ADD COLUMN verified_transaction boolean NOT NULL DEFAULT false;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'reviews' AND column_name = 'product_id') THEN
    ALTER TABLE public.reviews ALTER COLUMN product_id DROP NOT NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_reviews_order ON public.reviews(order_id);
CREATE INDEX IF NOT EXISTS idx_reviews_listing ON public.reviews(listing_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewee ON public.reviews(reviewee_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer ON public.reviews(reviewer_id);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reviews_select_all" ON public.reviews;
CREATE POLICY "reviews_select_all"
  ON public.reviews FOR SELECT TO authenticated, anon USING (true);

DROP POLICY IF EXISTS "reviews_insert_own" ON public.reviews;
DROP POLICY IF EXISTS "reviews_insert_reviewer" ON public.reviews;
CREATE POLICY "reviews_insert_reviewer"
  ON public.reviews FOR INSERT TO authenticated WITH CHECK (auth.uid() = reviewer_id);

DROP POLICY IF EXISTS "reviews_delete_own" ON public.reviews;
CREATE POLICY "reviews_delete_own"
  ON public.reviews FOR DELETE TO authenticated USING (auth.uid() = reviewer_id);


-- ============ 2. EXTEND LISTINGS & QUOTES (KEEP products, offers, favourite_products INTACT) ============
-- Ensure listings supports inventory & status metadata used by checkout/orders
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'transaction_status') THEN
    ALTER TABLE public.listings ADD COLUMN transaction_status text NOT NULL DEFAULT 'available'
      CHECK (transaction_status IN ('available', 'pending', 'sold'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'quantity') THEN
    ALTER TABLE public.listings ADD COLUMN quantity integer NOT NULL DEFAULT 1;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'listings' AND column_name = 'tags') THEN
    ALTER TABLE public.listings ADD COLUMN tags text[] NOT NULL DEFAULT '{}';
  END IF;
END $$;

-- Extend quotes to cover offer/counter-offer workflows cleanly
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'quotes' AND column_name = 'counter_amount') THEN
    ALTER TABLE public.quotes ADD COLUMN counter_amount numeric(10,2);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'quotes' AND column_name = 'updated_at') THEN
    ALTER TABLE public.quotes ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
END $$;

ALTER TABLE public.quotes DROP CONSTRAINT IF EXISTS quotes_status_check;
ALTER TABLE public.quotes ADD CONSTRAINT quotes_status_check
  CHECK (status IN ('pending', 'accepted', 'declined', 'rejected', 'countered', 'expired'));


-- ============ 3. ORDERS SCHEMA & RLS HARDENING ============
-- Allow startup-level orders without a specific listing_id and allow 'pending' initial status
ALTER TABLE public.orders ALTER COLUMN listing_id DROP NOT NULL;

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check
  CHECK (status IN ('pending', 'inquiry', 'quote_sent', 'accepted', 'in_progress', 'delivered', 'completed', 'reviewed', 'cancelled'));

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'amount_paise') THEN
    ALTER TABLE public.orders ADD COLUMN amount_paise bigint NOT NULL DEFAULT 0 CHECK (amount_paise >= 0);
    UPDATE public.orders SET amount_paise = ROUND(COALESCE(amount, 0) * 100)::bigint WHERE amount_paise = 0;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'currency') THEN
    ALTER TABLE public.orders ADD COLUMN currency text NOT NULL DEFAULT 'INR';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'payment_status') THEN
    ALTER TABLE public.orders ADD COLUMN payment_status text NOT NULL DEFAULT 'unpaid'
      CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'payment_method') THEN
    ALTER TABLE public.orders ADD COLUMN payment_method text;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'payment_ref') THEN
    ALTER TABLE public.orders ADD COLUMN payment_ref text;
  END IF;
END $$;

-- Composite and foreign-key indexes for fast order queries
CREATE INDEX IF NOT EXISTS idx_orders_buyer_created ON public.orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_seller_created ON public.orders(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_listing ON public.orders(listing_id);
CREATE INDEX IF NOT EXISTS idx_orders_startup ON public.orders(startup_id);
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON public.orders(payment_status);

-- Server-side enforcement on client INSERT: force status='pending', payment_status='unpaid', and derive amount from DB
CREATE OR REPLACE FUNCTION public.enforce_order_insert_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_price numeric(10,2);
  v_seller_id uuid;
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    NEW.status := 'pending';
    NEW.payment_status := 'unpaid';
    NEW.currency := 'INR';

    IF NEW.package_id IS NOT NULL THEN
      SELECT sp.price, l.seller_id INTO v_price, v_seller_id
      FROM public.service_packages sp
      JOIN public.listings l ON l.id = sp.listing_id
      WHERE sp.id = NEW.package_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid package_id';
      END IF;
      NEW.amount := v_price;
      NEW.seller_id := v_seller_id;
    ELSIF NEW.listing_id IS NOT NULL THEN
      SELECT l.base_price, l.seller_id INTO v_price, v_seller_id
      FROM public.listings l
      WHERE l.id = NEW.listing_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Invalid listing_id';
      END IF;
      NEW.amount := v_price;
      NEW.seller_id := v_seller_id;
    ELSE
      -- Custom startup-level inquiry without a listing: price starts at 0 until quote accepted
      NEW.amount := 0;
    END IF;

    NEW.amount_paise := ROUND(COALESCE(NEW.amount, 0) * 100)::bigint;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_enforce_insert_defaults ON public.orders;
CREATE TRIGGER orders_enforce_insert_defaults
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.enforce_order_insert_defaults();

-- Prevent non-service-role clients from tampering with financial/immutable columns or invalid status transitions
CREATE OR REPLACE FUNCTION public.protect_order_payment_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    IF NEW.amount IS DISTINCT FROM OLD.amount
       OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
       OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
       OR NEW.payment_ref IS DISTINCT FROM OLD.payment_ref
       OR NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
       OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
       OR NEW.listing_id IS DISTINCT FROM OLD.listing_id
       OR NEW.package_id IS DISTINCT FROM OLD.package_id
       OR NEW.startup_id IS DISTINCT FROM OLD.startup_id THEN
      RAISE EXCEPTION 'Protected order payment, item, or ownership fields cannot be modified from client';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF v_uid = OLD.buyer_id THEN
        IF NOT (
          (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'delivered' AND NEW.status = 'completed')
          OR (OLD.status = 'completed' AND NEW.status = 'reviewed')
          OR (OLD.status IN ('pending', 'inquiry', 'quote_sent', 'accepted') AND NEW.status = 'cancelled')
        ) THEN
          RAISE EXCEPTION 'Invalid buyer order status transition from % to %', OLD.status, NEW.status;
        END IF;
      ELSIF v_uid = OLD.seller_id THEN
        IF NOT (
          (OLD.status IN ('pending', 'inquiry') AND NEW.status IN ('quote_sent', 'accepted', 'in_progress'))
          OR (OLD.status = 'quote_sent' AND NEW.status = 'accepted')
          OR (OLD.status = 'accepted' AND NEW.status = 'in_progress')
          OR (OLD.status = 'in_progress' AND NEW.status = 'delivered')
          OR (OLD.status IN ('pending', 'inquiry', 'quote_sent', 'accepted') AND NEW.status = 'cancelled')
        ) THEN
          RAISE EXCEPTION 'Invalid seller order status transition from % to %', OLD.status, NEW.status;
        END IF;
      ELSE
        RAISE EXCEPTION 'Unauthorized order status update';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_protect_payment_fields ON public.orders;
CREATE TRIGGER orders_protect_payment_fields
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_payment_fields();

DROP POLICY IF EXISTS "orders_insert_buyer" ON public.orders;
CREATE POLICY "orders_insert_buyer"
  ON public.orders FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid());

DROP POLICY IF EXISTS "orders_update_participants" ON public.orders;
CREATE POLICY "orders_update_participants"
  ON public.orders FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid() OR seller_id = auth.uid())
  WITH CHECK (buyer_id = auth.uid() OR seller_id = auth.uid());


-- ============ 4. PAYMENT RECORDS & WEBHOOK IDEMPOTENCY (GATEWAY-AGNOSTIC) ============
CREATE TABLE IF NOT EXISTS public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  gateway_provider text NOT NULL DEFAULT 'razorpay',
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  gateway_signature text,
  method text CHECK (method IN ('card', 'netbanking', 'upi', 'wallet', 'emi', 'cod')),
  method_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'authorized', 'captured', 'failed', 'refunded')),
  failure_reason text,
  webhook_event_id text UNIQUE,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_records_order ON public.payment_records(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_buyer_created ON public.payment_records(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_records_seller_created ON public.payment_records(seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_records_status ON public.payment_records(status);
CREATE INDEX IF NOT EXISTS idx_payment_records_provider ON public.payment_records(gateway_provider);

ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;

-- Only participants can read their payment records; only service_role (Edge Functions) can write
DROP POLICY IF EXISTS "payment_records_select_participants" ON public.payment_records;
CREATE POLICY "payment_records_select_participants"
  ON public.payment_records FOR SELECT TO authenticated
  USING (buyer_id = auth.uid() OR seller_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_provider text NOT NULL DEFAULT 'razorpay',
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  gateway_order_id text,
  gateway_payment_id text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  processed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
-- No client policies on payment_webhook_events: service_role only


-- ============ 5. MISSING UPDATED_AT TRIGGERS ============
DROP TRIGGER IF EXISTS startups_updated_at ON public.startups;
CREATE TRIGGER startups_updated_at BEFORE UPDATE ON public.startups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS listings_updated_at ON public.listings;
CREATE TRIGGER listings_updated_at BEFORE UPDATE ON public.listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS orders_updated_at ON public.orders;
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS quotes_updated_at ON public.quotes;
CREATE TRIGGER quotes_updated_at BEFORE UPDATE ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS payment_records_updated_at ON public.payment_records;
CREATE TRIGGER payment_records_updated_at BEFORE UPDATE ON public.payment_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS startup_looking_for_updated_at ON public.startup_looking_for;
CREATE TRIGGER startup_looking_for_updated_at BEFORE UPDATE ON public.startup_looking_for
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS looking_for_responses_updated_at ON public.looking_for_responses;
CREATE TRIGGER looking_for_responses_updated_at BEFORE UPDATE ON public.looking_for_responses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ============ 6. STORAGE & 008 RLS FIXES ============
-- Scope deliverables bucket to order participants (expects path: <order_id>/<filename>)
DROP POLICY IF EXISTS "deliverables_access" ON storage.objects;
CREATE POLICY "deliverables_access_participants"
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'deliverables'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id::text = (storage.foldername(name))[1]
        AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid())
    )
  )
  WITH CHECK (
    bucket_id = 'deliverables'
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id::text = (storage.foldername(name))[1]
        AND (o.buyer_id = auth.uid() OR o.seller_id = auth.uid())
    )
  );

-- Scope 008 inserts to actual startup owner / applicant
DROP POLICY IF EXISTS "Authenticated users can create looking-for requests" ON public.startup_looking_for;
CREATE POLICY "Founders can create looking-for requests"
  ON public.startup_looking_for FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() IN (
      SELECT owner_id FROM public.startups WHERE id = startup_looking_for.startup_id
    )
  );

DROP POLICY IF EXISTS "Authenticated students can submit responses" ON public.looking_for_responses;
CREATE POLICY "Authenticated students can submit own responses"
  ON public.looking_for_responses FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = applicant_id);
