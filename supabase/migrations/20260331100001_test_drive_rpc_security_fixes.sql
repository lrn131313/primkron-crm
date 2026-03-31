-- ============================================================
-- Fix: Address security review findings for test drive RPCs
-- 1. Validate customer_id and assigned_agent_id belong to dealership
-- 2. Lock car row with FOR UPDATE to prevent sold-car race
-- 3. Catch unique_violation for phantom read race condition
-- 4. Add dealership_id to JOINs in get_active_test_drive_for_car
-- ============================================================

-- 1. Fix get_active_test_drive_for_car: join with dealership_id
CREATE OR REPLACE FUNCTION public.get_active_test_drive_for_car(
  p_dealership_id UUID,
  p_car_id UUID
)
RETURNS TABLE (
  id UUID,
  customer_id UUID,
  customer_first_name TEXT,
  customer_last_name TEXT,
  customer_company_name TEXT,
  customer_type TEXT,
  car_id UUID,
  assigned_agent_id UUID,
  agent_full_name TEXT,
  test_drive_date TIMESTAMPTZ,
  status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- RLS check: caller must belong to this dealership
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
      AND profiles.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  RETURN QUERY
  SELECT
    td.id,
    td.customer_id,
    c.first_name AS customer_first_name,
    c.last_name AS customer_last_name,
    c.company_name AS customer_company_name,
    c.customer_type,
    td.car_id,
    td.assigned_agent_id,
    p.full_name AS agent_full_name,
    td.test_drive_date,
    td.status
  FROM test_drives td
  LEFT JOIN customers c ON c.id = td.customer_id AND c.dealership_id = td.dealership_id
  LEFT JOIN profiles p ON p.id = td.assigned_agent_id AND p.dealership_id = td.dealership_id
  WHERE td.dealership_id = p_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled', 'in_progress')
  LIMIT 1;
END;
$$;

-- 2. Fix create_or_replace_test_drive: full security + race condition handling
CREATE OR REPLACE FUNCTION public.create_or_replace_test_drive(
  p_dealership_id UUID,
  p_customer_id UUID,
  p_car_id UUID,
  p_assigned_agent_id UUID DEFAULT NULL,
  p_test_drive_date TIMESTAMPTZ DEFAULT NULL,
  p_test_drive_route TEXT DEFAULT NULL,
  p_test_drive_duration INTEGER DEFAULT NULL,
  p_test_drive_km_start INTEGER DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_force_replace BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_existing RECORD;
  v_new_id UUID;
  v_car_status TEXT;
BEGIN
  -- Auth check: caller must belong to dealership
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = v_caller_id
      AND profiles.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  -- Validate car_id
  IF p_car_id IS NULL THEN
    RAISE EXCEPTION 'TD_CAR_REQUIRED';
  END IF;

  -- Validate customer belongs to same dealership
  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  -- Validate agent belongs to same dealership (if provided)
  IF p_assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = p_assigned_agent_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  -- Lock car row + check status (prevents sold-car race condition)
  SELECT status INTO v_car_status
  FROM cars
  WHERE id = p_car_id AND dealership_id = p_dealership_id
  FOR UPDATE;

  IF v_car_status IS NULL THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF v_car_status = 'sold' THEN
    RAISE EXCEPTION 'TD_CAR_SOLD';
  END IF;

  -- Lock and check for existing active TD on this car
  SELECT td.id, td.customer_id, td.status
  INTO v_existing
  FROM test_drives td
  WHERE td.dealership_id = p_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled', 'in_progress')
  FOR UPDATE;

  IF v_existing.id IS NOT NULL THEN
    IF NOT p_force_replace THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
    END IF;

    -- Cancel the old test drive
    UPDATE test_drives
    SET status = 'cancelled',
        notes = COALESCE(notes, '') || E'\n[Anulat automat — înlocuit cu test drive nou]',
        updated_at = NOW()
    WHERE id = v_existing.id;

    -- Log activity for cancellation
    INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
    SELECT
      p_dealership_id,
      v_caller_id,
      COALESCE(p.full_name, 'Utilizator'),
      'test_drive_cancelled',
      'test_drive',
      v_existing.id,
      p_car_id,
      v_existing.customer_id,
      'Test drive anulat automat (înlocuit)'
    FROM profiles p WHERE p.id = v_caller_id;
  END IF;

  -- Create the new test drive (catch unique violation from concurrent insert)
  BEGIN
    INSERT INTO test_drives (
      dealership_id, customer_id, car_id, assigned_agent_id,
      test_drive_date, test_drive_route, test_drive_duration,
      test_drive_km_start, notes, status, created_by
    ) VALUES (
      p_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, p_notes, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
  END;

  -- Log activity for creation
  INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
  SELECT
    p_dealership_id,
    v_caller_id,
    COALESCE(p.full_name, 'Utilizator'),
    'test_drive_created',
    'test_drive',
    v_new_id,
    p_car_id,
    p_customer_id,
    CASE WHEN v_existing.id IS NOT NULL
      THEN 'Test drive programat (a înlocuit test drive-ul anterior)'
      ELSE 'Test drive programat'
    END
  FROM profiles p WHERE p.id = v_caller_id;

  RETURN jsonb_build_object(
    'id', v_new_id,
    'replaced_id', v_existing.id,
    'status', 'created'
  );
END;
$$;
