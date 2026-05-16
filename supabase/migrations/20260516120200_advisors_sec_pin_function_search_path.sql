-- Advisors audit — SEC-W2
-- get_advisors security: function_search_path_mutable.
--
-- 22 of our own functions (excluding pg_trgm/unaccent extension-owned
-- functions, which the advisor correctly ignores) lack a pinned search_path.
-- On SECURITY DEFINER functions this is a real privilege-escalation vector
-- (search_path injection). Pinning to `public, pg_temp` is the project's
-- established hardening standard (already applied to most RPCs per prior
-- audits / rapoarte_rpc_hardening).
--
-- Dynamic loop so it stays correct regardless of exact signatures and is
-- idempotent. Extension-owned functions are explicitly excluded.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND (p.proconfig IS NULL
           OR NOT EXISTS (SELECT 1 FROM unnest(p.proconfig) c WHERE c LIKE 'search_path=%'))
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        JOIN pg_extension e ON e.oid = d.refobjid
        WHERE d.objid = p.oid AND d.deptype = 'e'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION public.%I(%s) SET search_path = public, pg_temp',
      r.proname, r.args
    );
  END LOOP;
END $$;
