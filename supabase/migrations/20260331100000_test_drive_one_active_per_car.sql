-- ============================================================
-- Migration: Enforce max 1 active test drive per car
-- - Partial unique index on (dealership_id, car_id) WHERE active
-- - RPC: create_or_replace_test_drive — atomic cancel-old + create-new
-- ============================================================

-- 0. Cleanup: cancel duplicate active TDs per car (keep the most recent one)
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY dealership_id, car_id
           ORDER BY COALESCE(test_drive_date, created_at) DESC
         ) AS rn
  FROM test_drives
  WHERE car_id IS NOT NULL
    AND status IN ('scheduled', 'in_progress')
)
UPDATE test_drives
SET status = 'cancelled',
    notes = COALESCE(notes, '') || E'\n[Anulat automat — migrare: o singură rezervare activă per mașină]',
    updated_at = NOW()
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- 1. Partial unique index: max 1 active TD per car
CREATE UNIQUE INDEX IF NOT EXISTS ux_test_drives_one_active_per_car
  ON test_drives (dealership_id, car_id)
  WHERE car_id IS NOT NULL AND status IN ('scheduled', 'in_progress');

-- 2. Helper: check if car has an active test drive (for frontend pre-check)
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
  LEFT JOIN customers c ON c.id = td.customer_id
  LEFT JOIN profiles p ON p.id = td.assigned_agent_id
  WHERE td.dealership_id = p_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled', 'in_progress')
  LIMIT 1;
END;
$$;

-- 3. Atomic RPC: create or replace test drive
--    If car already has active TD → cancels it, logs activity, creates new one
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
  -- Auth check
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

  -- Check if car is sold
  SELECT status INTO v_car_status
  FROM cars
  WHERE id = p_car_id AND dealership_id = p_dealership_id;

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
      -- Return conflict info so frontend can show confirmation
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

  -- Create the new test drive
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

-- Grant execute to authenticated users
GRANT EXECUTE ON FUNCTION public.get_active_test_drive_for_car(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_or_replace_test_drive(UUID, UUID, UUID, UUID, TIMESTAMPTZ, TEXT, INTEGER, INTEGER, TEXT, BOOLEAN) TO authenticated;
