-- =====================================================
-- SECURITY AND INTEGRITY FIXES
-- Bugs: #3, #6, #7, #9, #10, #13, #19, #20
-- =====================================================


-- =====================================================
-- BUG #3: is_complete bypass via explicit frontend set
-- Fix: update_onboarding_progress ALWAYS calculates
-- is_complete from step flags — never trusts input value
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_onboarding_progress()
RETURNS TRIGGER AS $$
DECLARE
  completed INTEGER := 0;
BEGIN
  -- Count completed steps (always recalculate, never trust input)
  IF NEW.step_company_info THEN completed := completed + 1; END IF;
  IF NEW.step_fiscal_data THEN completed := completed + 1; END IF;
  IF NEW.step_branding THEN completed := completed + 1; END IF;
  IF NEW.step_first_car THEN completed := completed + 1; END IF;
  IF NEW.step_first_customer THEN completed := completed + 1; END IF;
  IF NEW.step_invite_agent THEN completed := completed + 1; END IF;
  IF NEW.step_payment_method THEN completed := completed + 1; END IF;

  NEW.completed_steps := completed;
  NEW.is_complete := (completed = NEW.total_steps);

  IF NEW.is_complete AND NEW.completed_at IS NULL THEN
    NEW.completed_at := NOW();
  END IF;
  IF NOT NEW.is_complete THEN
    NEW.completed_at := NULL;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- =====================================================
-- BUG #6: Notifications INSERT policy too permissive
-- Fix: restrict INSERT to own user_id or same dealership
-- =====================================================

DROP POLICY IF EXISTS "Users and system can create notifications" ON notifications;
DROP POLICY IF EXISTS "System can create notifications" ON notifications;

CREATE POLICY "Users create notifications for own dealership"
ON notifications FOR INSERT
WITH CHECK (
  (
    user_id = auth.uid()
    OR (
      dealership_id = get_user_dealership_id(auth.uid())
      AND user_id IN (
        SELECT id FROM profiles
        WHERE dealership_id = get_user_dealership_id(auth.uid())
      )
    )
  )
  OR is_saas_admin(auth.uid())
);


-- =====================================================
-- BUG #7: onrc_companies has no RLS
-- Fix: enable RLS + read-only policy for authenticated users
-- No INSERT/UPDATE/DELETE policies → only service_role can write
-- =====================================================

ALTER TABLE onrc_companies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read onrc_companies" ON onrc_companies;

CREATE POLICY "Authenticated users can read onrc_companies"
ON onrc_companies FOR SELECT
USING (auth.role() = 'authenticated');


-- =====================================================
-- BUG #9: create_owner_dealership race condition
-- Fix: acquire advisory transaction lock keyed on user_id
-- at the top of the function, right after the auth check
-- =====================================================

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


-- =====================================================
-- BUG #10: cleanup_dealership_storage uses OLD.name
-- Fix: change OLD.name → OLD.company_name
-- =====================================================

CREATE OR REPLACE FUNCTION public.trigger_cleanup_dealership_storage()
RETURNS TRIGGER AS $$
DECLARE
  project_url TEXT;
  service_key TEXT;
  request_id BIGINT;
BEGIN
  -- Get settings from Supabase Vault or environment
  SELECT decrypted_secret INTO project_url
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_url'
    LIMIT 1;

  SELECT decrypted_secret INTO service_key
    FROM vault.decrypted_secrets
    WHERE name = 'service_role_key'
    LIMIT 1;

  -- If secrets not found, try app settings
  IF project_url IS NULL THEN
    project_url := current_setting('app.settings.supabase_url', true);
  END IF;

  IF service_key IS NULL THEN
    service_key := current_setting('app.settings.service_role_key', true);
  END IF;

  -- Only proceed if we have the required configuration
  IF project_url IS NOT NULL AND service_key IS NOT NULL THEN
    SELECT net.http_post(
      url := project_url || '/functions/v1/cleanup-dealership-storage',
      body := jsonb_build_object(
        'type', 'DELETE',
        'table', 'dealerships',
        'record', NULL,
        'old_record', jsonb_build_object(
          'id', OLD.id::TEXT,
          'name', OLD.company_name
        )
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      )
    ) INTO request_id;

    RAISE LOG 'Cleanup storage request sent for dealership %, request_id: %', OLD.id, request_id;
  ELSE
    RAISE WARNING 'Cannot cleanup storage: missing supabase_url or service_role_key configuration';
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


-- =====================================================
-- BUG #13: profiles.created_by FK without ON DELETE
-- Fix: drop and re-add with ON DELETE SET NULL
-- =====================================================

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_created_by_fkey;

ALTER TABLE profiles ADD CONSTRAINT profiles_created_by_fkey
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;


-- =====================================================
-- BUG #19: check_agent_limit trigger always skips
-- Fix: query user_roles directly for existing agents
-- instead of looking up the NEW profile's own (not-yet-inserted) role
-- =====================================================

CREATE OR REPLACE FUNCTION public.check_agent_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  max_limit INTEGER;
  v_dealership_id UUID;
BEGIN
  v_dealership_id := NEW.dealership_id;
  IF v_dealership_id IS NULL THEN RETURN NEW; END IF;

  -- Count existing agent profiles for this dealership
  SELECT COUNT(*) INTO current_count
  FROM profiles p
  JOIN user_roles ur ON p.id = ur.user_id
  WHERE p.dealership_id = v_dealership_id
    AND ur.role = 'agent';

  -- Get agent limit from active/trial subscription
  SELECT COALESCE(sp.max_agents, 999) INTO max_limit
  FROM subscriptions s
  JOIN subscription_plans sp ON s.plan_id = sp.id
  WHERE s.dealership_id = v_dealership_id
    AND s.status IN ('active', 'trial')
  LIMIT 1;

  IF max_limit IS NULL THEN max_limit := 999; END IF;

  IF current_count >= max_limit THEN
    RAISE EXCEPTION 'Limita de agenți a fost atinsă pentru acest plan.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;


-- =====================================================
-- BUG #20: log_activity logs NULL dealership_id
-- in server/trigger context where auth.uid() is NULL
-- Fix: COALESCE profile lookup with NEW/OLD.dealership_id
-- =====================================================

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_user_name TEXT;
  v_action_type TEXT;
  v_description TEXT;
BEGIN
  -- Get user details; fall back to record's dealership_id when
  -- auth.uid() is NULL (server/trigger context)
  SELECT dealership_id, full_name INTO v_dealership_id, v_user_name
  FROM public.profiles WHERE id = auth.uid();

  v_dealership_id := COALESCE(
    v_dealership_id,
    (CASE WHEN TG_OP != 'DELETE' THEN NEW.dealership_id ELSE NULL END),
    OLD.dealership_id
  );

  -- Determine action type based on operation
  IF TG_OP = 'INSERT' THEN
    v_action_type := TG_TABLE_NAME || '_created';
    v_description := 'Created new ' || TG_TABLE_NAME;
  ELSIF TG_OP = 'UPDATE' THEN
    v_action_type := TG_TABLE_NAME || '_updated';
    v_description := 'Updated ' || TG_TABLE_NAME;
  ELSIF TG_OP = 'DELETE' THEN
    v_action_type := TG_TABLE_NAME || '_deleted';
    v_description := 'Deleted ' || TG_TABLE_NAME;
  END IF;

  -- Insert activity log
  INSERT INTO public.activity_log (
    dealership_id,
    user_id,
    user_name,
    action_type,
    entity_type,
    entity_id,
    description,
    metadata
  ) VALUES (
    v_dealership_id,
    auth.uid(),
    v_user_name,
    v_action_type,
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    v_description,
    jsonb_build_object('operation', TG_OP)
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;
