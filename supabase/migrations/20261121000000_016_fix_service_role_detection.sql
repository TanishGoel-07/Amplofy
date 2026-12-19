-- bruhh postgrest doesnt set request.jwt.claim.role anymore, it uses request.jwt.claims json
-- that broke service_role checks and threw "reserved_quantity is server-managed" on checkout
-- dont touch this helper, it patches all the old functions in one go

CREATE OR REPLACE FUNCTION public.current_request_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    NULLIF(NULLIF(current_setting('request.jwt.claims', true), ''), 'null')::jsonb ->> 'role',
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    ''
  );
$$;

GRANT EXECUTE ON FUNCTION public.current_request_role() TO anon, authenticated, service_role;

DO $$
DECLARE
  fn record;
  def text;
  legacy_expr constant text := 'current_setting(''request.jwt.claim.role'', true)';
BEGIN
  FOR fn IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname <> 'current_request_role'
      AND p.prokind = 'f'
      AND p.prosrc LIKE '%request.jwt.claim.role%'
  LOOP
    def := pg_get_functiondef(fn.oid);
    def := replace(def, legacy_expr, 'public.current_request_role()');
    EXECUTE def;
    RAISE NOTICE 'Patched role detection in function %', fn.proname;
  END LOOP;
END $$;
