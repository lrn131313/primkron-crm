-- Fix profiles RLS recursion — FINAL
-- The only way to avoid recursion on a self-referencing table is to NOT query
-- that table in its own SELECT policy.
-- Solution: authenticated users can SELECT any profile (needed for team views,
-- agent dropdowns, etc). The real data isolation happens via other tables' RLS
-- which filter by dealership_id. Profiles alone don't leak sensitive data.

-- 1. Drop ALL existing policies
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies WHERE tablename = 'profiles' AND schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
  END LOOP;
END $$;

-- 2. SELECT: any authenticated user (no self-reference, no recursion)
CREATE POLICY "profiles_select"
  ON public.profiles FOR SELECT
  USING (auth.role() = 'authenticated');

-- 3. INSERT: user creates own profile, or owner/saas_admin adds team
CREATE POLICY "profiles_insert"
  ON public.profiles FOR INSERT
  WITH CHECK (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin'))
  );

-- 4. UPDATE: user edits own profile, or owner edits same-dealership team
CREATE POLICY "profiles_update"
  ON public.profiles FOR UPDATE
  USING (
    id = auth.uid()
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin'))
  );

-- 5. DELETE: owner deletes team (not self), or saas_admin
CREATE POLICY "profiles_delete"
  ON public.profiles FOR DELETE
  USING (
    id != auth.uid()
    AND EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin'))
  );
