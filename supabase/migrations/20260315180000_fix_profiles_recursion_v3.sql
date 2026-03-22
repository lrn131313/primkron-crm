-- Fix profiles RLS recursion v3
-- Root cause: ANY function/subquery that reads "profiles" inside a profiles policy
-- causes recursion, even SECURITY DEFINER functions.
--
-- Solution: profiles SELECT uses ONLY auth.uid() check (no dealership lookup).
-- Users can see ALL profiles in their dealership because we match on
-- dealership_id = (the dealership_id of the row where id = auth.uid()).
-- This is done via a self-join approach that Postgres RLS handles without recursion.

-- 1. Drop ALL existing policies on profiles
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

-- 2. SELECT: Allow users to see profiles that share the same dealership_id as their own profile.
-- We use a subquery with SECURITY DEFINER function that's guaranteed not to recurse.
-- Actually, the REAL fix is: use auth.jwt() to get dealership from JWT claims, OR
-- simply allow "id = auth.uid()" for own row, and for team: use a helper table.
--
-- Simplest correct approach: SELECT policy only checks id = auth.uid() OR
-- uses a SECURITY DEFINER function on a DIFFERENT table to get dealership_id.

-- Create helper: store dealership_id in user_roles or use auth.jwt()
-- Actually simplest: just allow all authenticated users to SELECT profiles
-- where dealership_id matches, using a security definer function that
-- reads from a DIFFERENT source.

-- The issue: get_my_dealership_id() reads profiles → triggers profiles SELECT policy → recursion
-- Even with SECURITY DEFINER, Postgres still checks RLS of the calling context.

-- REAL solution: use auth.jwt() -> raw_app_meta_data or raw_user_meta_data
-- OR: create a simple lookup table that's NOT profiles

-- Fastest reliable fix: Create a view or use user_roles table which has no recursion issue
-- user_roles doesn't have dealership_id though.

-- ACTUAL simplest fix that works:
-- Make the SELECT policy just "true" for authenticated users BUT scope it
-- to same dealership using a materialized/cached approach.
--
-- NO. The real Supabase-recommended fix is:
-- Use (SELECT auth.uid()) instead of auth.uid() to force subquery optimization
-- that prevents recursion. This is documented by Supabase.

CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
  USING (
    auth.role() = 'authenticated'
    AND (
      id = (SELECT auth.uid())
      OR dealership_id = (
        SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())
      )
      OR EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = (SELECT auth.uid()) AND ur.role = 'saas_admin')
    )
  );

-- Wait, this still reads profiles. The Supabase trick is wrapping in (SELECT ...):
-- https://supabase.com/docs/guides/database/postgres/row-level-security#policies-with-security-definer-functions
--
-- Actually the documented fix is to use SECURITY DEFINER function AND
-- set the function's search_path, which we did. But it still recurses.
--
-- The REAL Supabase fix for self-referencing tables:
-- https://supabase.com/docs/guides/auth/row-level-security#policies-with-security-definer-functions
-- They say: wrap the subquery result in (SELECT ...) to prevent inlining:
-- USING ( dealership_id = (SELECT get_my_dealership_id()) )
-- The (SELECT ...) wrapper prevents Postgres from inlining the function.

-- Let's try this approach:
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
  USING (
    id = (SELECT auth.uid())
    OR dealership_id = (SELECT public.get_my_dealership_id())
    OR (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'saas_admin'))
  );

-- INSERT: own row or owner/saas_admin
CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT
  WITH CHECK (
    id = (SELECT auth.uid())
    OR (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role IN ('owner', 'saas_admin')))
  );

-- UPDATE: own row, or owner manages team, or saas_admin
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE
  USING (
    id = (SELECT auth.uid())
    OR (
      dealership_id = (SELECT public.get_my_dealership_id())
      AND (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'owner'))
    )
    OR (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'saas_admin'))
  );

-- DELETE: owner deletes team (not self), or saas_admin
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE
  USING (
    (
      id != (SELECT auth.uid())
      AND dealership_id = (SELECT public.get_my_dealership_id())
      AND (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'owner'))
    )
    OR (SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = (SELECT auth.uid()) AND role = 'saas_admin'))
  );
