-- ============================================================
-- log_activity RPC: server-side activity logging with
-- unforgeable identity (reads user from auth.uid())
-- ============================================================

-- 1. Create the RPC function
CREATE OR REPLACE FUNCTION public.log_activity(
  p_action_type  TEXT,
  p_entity_type  TEXT,
  p_entity_id    UUID     DEFAULT NULL,
  p_customer_id  UUID     DEFAULT NULL,
  p_car_id       UUID     DEFAULT NULL,
  p_description  TEXT     DEFAULT '',
  p_metadata     JSONB    DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id       UUID;
  v_dealership_id UUID;
  v_user_name     TEXT;
  v_log_id        UUID;
BEGIN
  -- Validate inputs (no hardcoded allowlists — just length/emptiness)
  IF p_action_type IS NULL OR length(trim(p_action_type)) = 0 THEN
    RAISE EXCEPTION 'p_action_type must be a non-empty string';
  END IF;
  IF length(p_action_type) > 100 THEN
    RAISE EXCEPTION 'p_action_type must be <= 100 characters';
  END IF;
  IF p_entity_type IS NULL OR length(trim(p_entity_type)) = 0 THEN
    RAISE EXCEPTION 'p_entity_type must be a non-empty string';
  END IF;
  IF length(p_entity_type) > 50 THEN
    RAISE EXCEPTION 'p_entity_type must be <= 50 characters';
  END IF;

  -- Get unforgeable identity from auth context
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Resolve dealership_id and user_name from profiles
  SELECT p.dealership_id, COALESCE(p.full_name, 'Utilizator')
    INTO v_dealership_id, v_user_name
    FROM profiles p
   WHERE p.id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership';
  END IF;

  -- Insert the activity log entry
  INSERT INTO activity_log (
    dealership_id, user_id, user_name,
    action_type, entity_type, entity_id,
    customer_id, car_id,
    description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, v_user_name,
    trim(p_action_type), trim(p_entity_type), p_entity_id,
    p_customer_id, p_car_id,
    p_description, p_metadata
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- 2. Revoke direct INSERT from authenticated users.
--    The RPC (SECURITY DEFINER) inserts as the function owner,
--    bypassing RLS. Authenticated users can no longer INSERT directly.
DROP POLICY IF EXISTS "Users can log activity" ON public.activity_log;
REVOKE INSERT ON public.activity_log FROM authenticated;

-- 3. Grant execute on the RPC to authenticated users
GRANT EXECUTE ON FUNCTION public.log_activity(TEXT, TEXT, UUID, UUID, UUID, TEXT, JSONB)
  TO authenticated;

-- 4. Add a comment for documentation
COMMENT ON FUNCTION public.log_activity(TEXT, TEXT, UUID, UUID, UUID, TEXT, JSONB) IS
  'Server-side activity logger. Reads identity from auth.uid(). '
  'Validates action_type (non-empty, <=100 chars) and entity_type (non-empty, <=50 chars). '
  'No hardcoded allowlists — new action/entity types work without migration changes.';
