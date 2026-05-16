-- Advisors audit — SEC-W1 (safe subset)
-- get_advisors security: anon/authenticated_security_definer_function_executable.
--
-- ~95 trigger-returning functions in public are EXECUTE-able by anon /
-- authenticated and therefore callable via /rest/v1/rpc/<name>. Trigger
-- functions must never be invoked directly.
--
-- SAFETY: revoking EXECUTE does NOT stop a trigger from firing — Postgres
-- runs trigger functions with the trigger owner's rights, independent of the
-- caller's EXECUTE grant. So this is pure attack-surface reduction with zero
-- functional impact on trigger behavior.
--
-- SCOPE: only functions whose return type is `trigger`. Non-trigger
-- SECURITY DEFINER RPCs are intentionally left alone here — some are meant
-- for anon (public share links: get_shared_car / get_shared_comparison) and
-- the rest already self-gate on auth.uid() (INV-54/61, spot-verified). A
-- blanket anon revoke on those is deferred to a reviewed slice.

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prorettype = 'trigger'::regtype
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        JOIN pg_extension e ON e.oid = d.refobjid
        WHERE d.objid = p.oid AND d.deptype = 'e'
      )
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM anon, authenticated',
      r.proname, r.args
    );
  END LOOP;
END $$;
