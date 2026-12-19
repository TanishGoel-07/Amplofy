-- ============================================================================
-- AMPLOFY MIGRATION: 011_order_e2ee.sql
-- End-to-End Encryption (ECDH P-256 + AES-256-GCM) metadata for order messages
-- and order notes. Payment data is NOT encrypted here (handled by the payment gateway).
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'e2ee_public_key'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN e2ee_public_key jsonb;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'is_encrypted'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN is_encrypted boolean NOT NULL DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'encryption_version'
  ) THEN
    ALTER TABLE public.orders ADD COLUMN encryption_version integer NOT NULL DEFAULT 1;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'order_notes' AND column_name = 'is_encrypted'
  ) THEN
    ALTER TABLE public.order_notes ADD COLUMN is_encrypted boolean NOT NULL DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'order_notes' AND column_name = 'encryption_version'
  ) THEN
    ALTER TABLE public.order_notes ADD COLUMN encryption_version integer NOT NULL DEFAULT 1;
  END IF;
END $$;

-- Keep protect_order_payment_fields in sync with payment_method / payment_ref protection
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
