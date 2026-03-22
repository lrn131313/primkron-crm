-- Migration: 20260228140000_fix_subscription_and_rls.sql
-- Fixes:
--   Bug #1  (CRITICAL) - create_owner_dealership queries WHERE slug = 'basic' but column is named 'code'
--   Bug #18 (MEDIUM)   - onboarding_progress INSERT policy too permissive (WITH CHECK (true))
--
-- Bug #22 (MEDIUM) is a frontend fix and is NOT included here.

-- =============================================================================
-- Bug #1: Fix `slug` vs `code` column mismatch in create_owner_dealership
-- =============================================================================
-- The subscription_plans table uses a column named `code`, not `slug`.
-- Recreate the function with the correct column reference.

CREATE OR REPLACE FUNCTION public.create_owner_dealership(p_user_id UUID, p_email TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_existing_dealership_id UUID;
  v_temp_cui TEXT;
  v_basic_plan_id UUID;
BEGIN
  -- SECURITY: Verify the caller is the same user
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Nu poți crea un dealership pentru alt utilizator.';
  END IF;

  -- CONCURRENCY: Serialize concurrent calls for the same user
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::TEXT));

  -- Check if user already has a dealership (idempotent)
  SELECT dealership_id INTO v_existing_dealership_id
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_existing_dealership_id IS NOT NULL THEN
    RETURN v_existing_dealership_id;
  END IF;

  -- Generate temp CUI
  v_temp_cui := 'TEMP_' || p_user_id::TEXT;

  -- Create dealership
  INSERT INTO public.dealerships (company_name, email, cui)
  VALUES ('Companie nouă', p_email, v_temp_cui)
  RETURNING id INTO v_dealership_id;

  -- Create or update profile
  INSERT INTO public.profiles (id, dealership_id, email, full_name)
  VALUES (p_user_id, v_dealership_id, p_email, '')
  ON CONFLICT (id) DO UPDATE SET
    dealership_id = v_dealership_id,
    email = p_email;

  -- Assign owner role
  INSERT INTO public.user_roles (user_id, dealership_id, role)
  VALUES (p_user_id, v_dealership_id, 'owner')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create trial subscription if basic plan exists
  -- FIX: Changed WHERE slug = 'basic' to WHERE code = 'basic'
  SELECT id INTO v_basic_plan_id
  FROM public.subscription_plans
  WHERE code = 'basic'
  LIMIT 1;

  IF v_basic_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions (
      dealership_id,
      plan_id,
      status,
      current_period_start,
      current_period_end
    ) VALUES (
      v_dealership_id,
      v_basic_plan_id,
      'trial',
      NOW(),
      NOW() + INTERVAL '14 days'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_dealership_id;
END;
$$;

-- =============================================================================
-- Bug #18: Tighten onboarding_progress INSERT policy
-- =============================================================================
-- The old policy used WITH CHECK (true) which allowed any authenticated user
-- to insert onboarding records for any dealership. Restrict to:
--   - The user's own dealership
--   - SaaS admins
--   - Service-role / triggers (auth.uid() IS NULL)

DROP POLICY IF EXISTS "System creates onboarding" ON onboarding_progress;

CREATE POLICY "System creates onboarding"
ON onboarding_progress FOR INSERT
WITH CHECK (
  dealership_id = get_user_dealership_id(auth.uid())
  OR is_saas_admin(auth.uid())
  OR auth.uid() IS NULL
);
