-- ============================================================================
-- AMPLOFY MIGRATION: 010_test_super_accounts.sql
-- 1. Add is_super_admin flag on profiles (protected from client self-promotion)
-- 2. Create 2 real auth.users + profiles test accounts with 0 restrictions
-- 3. Grant full RLS bypass to is_super_admin() across marketplace & storage
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Add is_super_admin column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'is_super_admin'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN is_super_admin boolean NOT NULL DEFAULT false;
  END IF;
END $$;

-- Prevent client API callers (anon/authenticated) from setting is_super_admin = true
-- (Allows service_role Edge Functions and direct Postgres migrations/SQL admin)
CREATE OR REPLACE FUNCTION public.protect_profile_admin_flag()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') IN ('authenticated', 'anon') THEN
    IF NEW.is_super_admin IS DISTINCT FROM OLD.is_super_admin THEN
      RAISE EXCEPTION 'is_super_admin cannot be modified from client';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_protect_admin_flag ON public.profiles;
CREATE TRIGGER profiles_protect_admin_flag
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_admin_flag();

-- Helper function used in RLS policies & triggers
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_super_admin = true
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_super_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- 2. Create 2 real auth.users test accounts (real UUIDs, real Supabase Auth)
--    Account 1 (Buyer / Tester 1):  test1@amplofy.dev / AmplofyTest#2026
--    Account 2 (Seller / Tester 2): test2@amplofy.dev / AmplofyTest#2026
DO $$
DECLARE
  u1 uuid := '00000000-0000-4000-a000-000000000001';
  u2 uuid := '00000000-0000-4000-a000-000000000002';
  pw_hash text;
BEGIN
  -- Ensure pgcrypto is resolvable on both Supabase Cloud (extensions schema) and local Postgres
  SET LOCAL search_path = public, extensions;
  pw_hash := crypt('AmplofyTest#2026', gen_salt('bf'));

  INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
  )
  VALUES
    (
      u1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test1@amplofy.dev', pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Test Admin 1 (Buyer)","username":"test_admin_1"}'::jsonb,
      now(), now(), '', '', '', ''
    ),
    (
      u2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'test2@amplofy.dev', pw_hash, now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"name":"Test Admin 2 (Founder)","username":"test_admin_2"}'::jsonb,
      now(), now(), '', '', '', ''
    )
  ON CONFLICT DO NOTHING;

  -- Ensure auth.identities exist for email/password login
  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
  )
  VALUES
    (
      u1, u1,
      jsonb_build_object('sub', u1::text, 'email', 'test1@amplofy.dev'),
      'email', u1::text, now(), now(), now()
    ),
    (
      u2, u2,
      jsonb_build_object('sub', u2::text, 'email', 'test2@amplofy.dev'),
      'email', u2::text, now(), now(), now()
    )
  ON CONFLICT DO NOTHING;

  -- Promote both profiles to unrestricted super_admin test accounts
  INSERT INTO public.profiles (id, email, username, name, verified, is_verified, verification_status, account_type, role, is_super_admin)
  VALUES
    (u1, 'test1@amplofy.dev', 'test_admin_1', 'Test Admin 1 (Buyer)', true, true, 'verified', 'buyer', 'admin', true),
    (u2, 'test2@amplofy.dev', 'test_admin_2', 'Test Admin 2 (Founder)', true, true, 'verified', 'startup', 'admin', true)
  ON CONFLICT (id) DO UPDATE SET
    verified = true,
    is_verified = true,
    verification_status = 'verified',
    role = 'admin',
    is_super_admin = true;
END $$;

-- 3. Allow super_admin test accounts to bypass order triggers & all RLS restrictions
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
  IF COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     AND NOT public.is_super_admin() THEN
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
      NEW.amount := 0;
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
    IF NEW.amount IS DISTINCT FROM OLD.amount
       OR NEW.amount_paise IS DISTINCT FROM OLD.amount_paise
       OR NEW.currency IS DISTINCT FROM OLD.currency
       OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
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

-- Grant full RLS bypass to super_admin on all key tables
DO $$
DECLARE
  tbl text;
  tables text[] := ARRAY[
    'profiles', 'startups', 'startup_members', 'listings', 'service_packages',
    'orders', 'quotes', 'order_notes', 'reviews', 'payment_records',
    'startup_looking_for', 'looking_for_responses', 'notifications'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "super_admin_all_%s" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "super_admin_all_%s" ON public.%I FOR ALL TO authenticated USING (public.is_super_admin()) WITH CHECK (public.is_super_admin())',
      tbl, tbl
    );
  END LOOP;
END $$;

DROP POLICY IF EXISTS "super_admin_storage_all" ON storage.objects;
CREATE POLICY "super_admin_storage_all"
  ON storage.objects FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
