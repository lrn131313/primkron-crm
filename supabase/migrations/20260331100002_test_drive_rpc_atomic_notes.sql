-- ============================================================
-- Fix: Move notes insertion into RPC for atomic transaction
-- Add p_customer_feedback param, insert both notes inside same tx
-- ============================================================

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
  p_force_replace BOOLEAN DEFAULT FALSE,
  p_customer_feedback TEXT DEFAULT NULL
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
      test_drive_km_start, notes, customer_feedback, status, created_by
    ) VALUES (
      p_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, p_notes, p_customer_feedback, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
  END;

  -- Insert notes into test_drive_notes (atomic — same transaction)
  IF p_notes IS NOT NULL AND TRIM(p_notes) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_notes), 'note');
  END IF;

  IF p_customer_feedback IS NOT NULL AND TRIM(p_customer_feedback) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_customer_feedback), 'feedback');
  END IF;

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

-- Re-grant (signature changed — new param added)
GRANT EXECUTE ON FUNCTION public.create_or_replace_test_drive(UUID, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN, TEXT) TO authenticated;
