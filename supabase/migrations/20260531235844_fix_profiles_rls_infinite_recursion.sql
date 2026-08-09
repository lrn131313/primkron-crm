-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Fix profiles RLS infinite recursion (42P17). The profiles write policies
-- inline-queried user_roles, whose SELECT policy queries profiles back →
-- re-entrant evaluation on any profile WRITE → "infinite recursion detected in
-- policy for relation profiles". This 500s the on-login last_login self-PATCH
-- and hangs the new-user onboarding load on an infinite spinner.
--
-- Fix: replace the inline `EXISTS (SELECT FROM user_roles ...)` with the SAME
-- SECURITY DEFINER helpers user_roles' own policies already use
-- (is_dealership_owner = has_role(uid,'owner'), is_saas_admin = has_role(uid,
-- 'saas_admin')). Being SECURITY DEFINER they don't re-enter user_roles RLS, so
-- the loop is broken. Allowed-role set (owner|saas_admin) + the self-write
-- branch (auth.uid()=id) are preserved exactly — no access change.

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles
  FOR UPDATE TO public
  USING (
    ((SELECT auth.uid()) = id)
    OR is_saas_admin((SELECT auth.uid()))
    OR is_dealership_owner((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles
  FOR INSERT TO public
  WITH CHECK (
    ((SELECT auth.uid()) = id)
    OR is_saas_admin((SELECT auth.uid()))
    OR is_dealership_owner((SELECT auth.uid()))
  );

DROP POLICY IF EXISTS profiles_delete ON public.profiles;
CREATE POLICY profiles_delete ON public.profiles
  FOR DELETE TO public
  USING (
    is_saas_admin((SELECT auth.uid()))
    OR is_dealership_owner((SELECT auth.uid()))
  );;
