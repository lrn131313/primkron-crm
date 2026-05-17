-- Advisors audit — PERF-1 (auth_rls_initplan x241)
--
-- Every public RLS policy that calls auth.uid()/auth.jwt()/auth.role()
-- directly re-evaluates that function once PER ROW scanned. Wrapping the
-- call in a scalar subquery — (select auth.uid()) — makes the planner
-- treat it as an InitPlan: computed ONCE per query. This is the canonical
-- Supabase fix and is **semantically identical** (same value, just hoisted)
-- — it does NOT change who can access what, only execution speed.
--
-- Uses ALTER POLICY so policy name / roles / command are untouched; only
-- the USING / WITH CHECK expression text is rebuilt. The rewrite is
-- idempotent: it first unwraps any existing (select auth.X()) then wraps
-- all auth.X(), so re-running is a no-op and mixed states are normalised.

DO $$
DECLARE
  r record;
  q text;
  w text;
  has_q boolean;
  has_w boolean;
BEGIN
  FOR r IN
    SELECT pol.polname,
           c.relname AS tbl,
           pol.polrelid,
           pol.polqual,
           pol.polwithcheck
    FROM pg_policy pol
    JOIN pg_class c ON c.oid = pol.polrelid
    WHERE c.relnamespace = 'public'::regnamespace
      AND (
        (pol.polqual IS NOT NULL
          AND pg_get_expr(pol.polqual, pol.polrelid) ~ 'auth\.(uid|jwt|role)\(\)')
        OR (pol.polwithcheck IS NOT NULL
          AND pg_get_expr(pol.polwithcheck, pol.polrelid) ~ 'auth\.(uid|jwt|role)\(\)')
      )
  LOOP
    has_q := r.polqual IS NOT NULL;
    has_w := r.polwithcheck IS NOT NULL;

    IF has_q THEN
      q := pg_get_expr(r.polqual, r.polrelid);
      q := regexp_replace(q, '\(\s*select\s+(auth\.(uid|jwt|role)\(\))\s*\)', '\1', 'gi');
      q := regexp_replace(q, 'auth\.(uid|jwt|role)\(\)', '(select auth.\1())', 'g');
    END IF;

    IF has_w THEN
      w := pg_get_expr(r.polwithcheck, r.polrelid);
      w := regexp_replace(w, '\(\s*select\s+(auth\.(uid|jwt|role)\(\))\s*\)', '\1', 'gi');
      w := regexp_replace(w, 'auth\.(uid|jwt|role)\(\)', '(select auth.\1())', 'g');
    END IF;

    IF has_q AND has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s) WITH CHECK (%s)',
                     r.polname, r.tbl, q, w);
    ELSIF has_q THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)',
                     r.polname, r.tbl, q);
    ELSIF has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I WITH CHECK (%s)',
                     r.polname, r.tbl, w);
    END IF;
  END LOOP;
END $$;
