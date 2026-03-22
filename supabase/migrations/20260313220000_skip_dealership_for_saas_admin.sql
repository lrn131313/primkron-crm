-- Fix: saas_admin users should NOT get a dealership auto-created on login.
-- The RPC only checked if dealership_id was non-null on profiles,
-- but saas_admin users have dealership_id = NULL by design.
-- Now we also check user_roles for saas_admin role and skip creation.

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
  v_is_saas_admin BOOLEAN;
BEGIN
  -- SECURITY: Verify the caller is the same user (IS DISTINCT FROM handles NULL safely)
  IF p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Nu poți crea un dealership pentru alt utilizator.';
  END IF;

  -- Check if user is saas_admin — they don't need dealerships
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_user_id AND role = 'saas_admin'
  ) INTO v_is_saas_admin;

  IF v_is_saas_admin THEN
    RETURN NULL; -- saas_admin does not need a dealership
  END IF;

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
  SELECT id INTO v_basic_plan_id
  FROM public.subscription_plans
  WHERE slug = 'basic'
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
