-- Advisors audit — SEC-W1 follow-up (completes 20260516120300)
--
-- Postgres auto-grants EXECUTE on every function TO PUBLIC. anon /
-- authenticated inherit EXECUTE via PUBLIC, so revoking only from
-- anon/authenticated left 86 trigger functions still reachable via
-- /rest/v1/rpc/ (verified post-migration: 95 → 86 still exec-able).
--
-- This revokes EXECUTE from PUBLIC (and re-asserts anon/authenticated) on
-- every public trigger-returning function. Still safe — triggers fire with
-- the trigger owner's rights, not the caller's EXECUTE grant. service_role
-- and the function owner retain EXECUTE.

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
      'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM PUBLIC, anon, authenticated',
      r.proname, r.args
    );
  END LOOP;
END $$;
