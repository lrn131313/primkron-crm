-- Fix: Update create_owner_dealership to use unique temporary CUI instead of static RO00000000
CREATE OR REPLACE FUNCTION public.create_owner_dealership(p_user_id uuid, p_email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_basic_plan_id UUID;
  v_trial_end TIMESTAMPTZ;
  v_existing_dealership_id UUID;
  v_temp_cui TEXT;
BEGIN
  -- Check if user already has a profile with dealership
  SELECT dealership_id INTO v_existing_dealership_id
  FROM public.profiles
  WHERE id = p_user_id;
  
  -- If already has dealership, return it
  IF v_existing_dealership_id IS NOT NULL THEN
    RETURN v_existing_dealership_id;
  END IF;
  
  -- Generate unique temporary CUI based on user_id (guaranteed unique)
  v_temp_cui := 'TEMP_' || p_user_id::TEXT;
  
  -- Create new dealership with unique temporary CUI
  INSERT INTO public.dealerships (company_name, email, cui)
  VALUES ('Companie nouă', p_email, v_temp_cui)
  RETURNING id INTO v_dealership_id;
  
  -- Create or update profile
  INSERT INTO public.profiles (id, dealership_id, email, full_name)
  VALUES (p_user_id, v_dealership_id, p_email, '')
  ON CONFLICT (id) DO UPDATE SET
    dealership_id = v_dealership_id,
    updated_at = NOW();
  
  -- Assign owner role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_user_id, 'owner')
  ON CONFLICT (user_id, role) DO NOTHING;
  
  -- Get basic plan id
  SELECT id INTO v_basic_plan_id 
  FROM public.subscription_plans 
  WHERE code = 'basic' 
  LIMIT 1;
  
  -- Create trial subscription (14 days)
  v_trial_end := NOW() + INTERVAL '14 days';
  
  IF v_basic_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions (
      dealership_id, 
      plan_id, 
      status, 
      current_period_start, 
      current_period_end, 
      trial_ends_at
    )
    VALUES (
      v_dealership_id, 
      v_basic_plan_id, 
      'trial', 
      NOW(), 
      v_trial_end, 
      v_trial_end
    );
  END IF;
  
  -- Note: onboarding_progress is created automatically by trigger create_onboarding_progress()
  
  RETURN v_dealership_id;
END;
$function$;

-- Cleanup: Delete orphan dealership with static CUI (no profiles associated)
DELETE FROM dealerships 
WHERE cui = 'RO00000000' 
AND NOT EXISTS (SELECT 1 FROM profiles WHERE dealership_id = dealerships.id);