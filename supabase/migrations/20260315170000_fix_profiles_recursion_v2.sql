-- Fix profiles RLS recursion v2
-- Problem: multiple overlapping policies on profiles, some do subquery on profiles itself
-- Solution: DROP ALL policies, recreate clean ones using SECURITY DEFINER helper

-- 1. Ensure helper function exists
CREATE OR REPLACE FUNCTION public.get_my_dealership_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dealership_id FROM profiles WHERE id = auth.uid();
$$;

-- 2. DROP ALL existing policies on profiles (nuclear cleanup)
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies WHERE tablename = 'profiles' AND schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
    RAISE NOTICE 'Dropped policy: %', pol.policyname;
  END LOOP;
END $$;

-- 3. Recreate clean policies (NO subqueries on profiles - use helper function or auth.uid())

-- SELECT: user sees own row + same dealership (via helper) + saas_admin
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR dealership_id = public.get_my_dealership_id()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

-- INSERT: own row (signup), owner adds team, saas_admin, or service_role (triggers)
CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT
  WITH CHECK (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin'))
  );

-- UPDATE: own row, or owner updates team, or saas_admin
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE
  USING (
    id = auth.uid()
    OR (
      dealership_id = public.get_my_dealership_id()
      AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'owner')
    )
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

-- DELETE: owner deletes team members (not self), or saas_admin
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE
  USING (
    (
      id != auth.uid()
      AND dealership_id = public.get_my_dealership_id()
      AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'owner')
    )
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );
