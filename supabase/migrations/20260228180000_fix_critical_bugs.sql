-- Fix critical bugs found during onboarding audit
-- 1. create_owner_dealership: user_roles INSERT uses non-existent dealership_id column
-- 2. create_owner_dealership: missing trial_ends_at in subscriptions INSERT

CREATE OR REPLACE FUNCTION public.create_owner_dealership(p_user_id UUID, p_email TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_existing_dealership_id UUID;
  v_basic_plan_id UUID;
BEGIN
  -- Security: only the authenticated user can create their own dealership
  IF p_user_id != auth.uid() THEN
    RAISE EXCEPTION 'Nu poți crea un dealership pentru alt utilizator';
  END IF;

  -- Prevent race condition: advisory lock on user ID
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::TEXT));

  -- Check if user already has a dealership
  SELECT dealership_id INTO v_existing_dealership_id
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_existing_dealership_id IS NOT NULL THEN
    RETURN v_existing_dealership_id;
  END IF;

  -- Create dealership with temp values
  INSERT INTO public.dealerships (company_name, cui, email)
  VALUES (
    'Companie nouă',
    'TEMP_' || substr(gen_random_uuid()::text, 1, 8),
    p_email
  )
  RETURNING id INTO v_dealership_id;

  -- Create/update profile
  INSERT INTO public.profiles (id, dealership_id, email, full_name)
  VALUES (p_user_id, v_dealership_id, p_email, '')
  ON CONFLICT (id) DO UPDATE SET
    dealership_id = v_dealership_id,
    email = p_email;

  -- Assign owner role (user_roles has: id, user_id, role, created_at — NO dealership_id)
  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'owner')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create trial subscription if basic plan exists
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
      current_period_end,
      trial_ends_at
    ) VALUES (
      v_dealership_id,
      v_basic_plan_id,
      'trial',
      NOW(),
      NOW() + INTERVAL '14 days',
      NOW() + INTERVAL '14 days'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_dealership_id;
END;
$$;
