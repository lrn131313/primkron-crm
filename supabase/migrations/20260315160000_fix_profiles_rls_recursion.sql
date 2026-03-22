-- Fix infinite recursion in profiles RLS policies
-- Root cause: policies on "profiles" do SELECT FROM profiles → triggers same policy → infinite loop
-- Fix: SECURITY DEFINER helper function that bypasses RLS

-- 1. Helper function (bypasses RLS via SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.get_my_dealership_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dealership_id FROM profiles WHERE id = auth.uid();
$$;

-- 2. Replace profiles policies with non-recursive versions
DROP POLICY IF EXISTS "Users can view same dealership profiles" ON public.profiles;
CREATE POLICY "Users can view same dealership profiles"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR dealership_id = public.get_my_dealership_id()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS "Users can update own profile or owner manages team" ON public.profiles;
CREATE POLICY "Users can update own profile or owner manages team"
  ON public.profiles FOR UPDATE
  USING (
    id = auth.uid()
    OR (
      dealership_id = public.get_my_dealership_id()
      AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'owner')
    )
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS "Owner or admin can insert profiles" ON public.profiles;
CREATE POLICY "Owner or admin can insert profiles"
  ON public.profiles FOR INSERT
  WITH CHECK (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin'))
  );

DROP POLICY IF EXISTS "Owner can delete team members" ON public.profiles;
CREATE POLICY "Owner can delete team members"
  ON public.profiles FOR DELETE
  USING (
    id != auth.uid()
    AND (
      (dealership_id = public.get_my_dealership_id() AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'owner'))
      OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
    )
  );

-- 3. Replace ALL other policies that had "SELECT dealership_id FROM profiles WHERE id = auth.uid()"
-- with the helper function to prevent future recursion issues if profiles policies change

-- Helper: rewrite pattern for all tables with dealership_id
-- Old: dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
-- New: dealership_id = public.get_my_dealership_id()

-- We only need to fix policies that were created in 20260315150000_fix_rls_using_true.sql
-- since those are the ones using the subquery pattern.
-- Actually, those won't cause recursion on OTHER tables (only profiles policy causes recursion
-- because it queries profiles itself). But using the helper is cleaner and faster.

-- For now, the critical fix is just on profiles table (sections 1-2 above).
-- The other tables' policies query profiles via subquery, which works fine because
-- the CALLING table is not profiles, so there's no recursion.
-- The recursion ONLY happens when profiles policy queries profiles.
