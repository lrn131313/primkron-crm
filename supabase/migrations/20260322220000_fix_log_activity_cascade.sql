-- Fix: log_activity() trigger crashes during CASCADE DELETE on dealerships
-- When a dealership is deleted, child rows (cars, customers, etc.) are cascade-deleted.
-- The trigger fires on each child DELETE and tries to INSERT into activity_log
-- with a dealership_id that no longer exists, causing FK violation.
-- Fix: skip logging when the dealership no longer exists (cascade scenario).

CREATE OR REPLACE FUNCTION public.log_activity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

  -- Skip logging if dealership is being deleted (CASCADE delete scenario)
  IF v_dealership_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = v_dealership_id
  ) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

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
