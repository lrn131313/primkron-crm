-- ============================================================
-- Test Drive Command RPCs: server-side business logic
-- Depends on: log_activity() RPC (Feature 1)
-- ============================================================

-- ─── PRIVATE HELPERS ─────────────────────────────────────────

-- 1. Assert test drive belongs to user's dealership
CREATE OR REPLACE FUNCTION public._assert_test_drive_belongs_to_dealership(
  p_test_drive_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM test_drives
    WHERE id = p_test_drive_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Test drive not found or access denied';
  END IF;
END;
$$;

-- 2. Validate status transition is legal
CREATE OR REPLACE FUNCTION public._validate_test_drive_status_transition(
  p_current_status TEXT,
  p_new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT (
    (p_current_status = 'scheduled'   AND p_new_status IN ('in_progress', 'cancelled', 'no_show')) OR
    (p_current_status = 'in_progress' AND p_new_status IN ('completed', 'cancelled')) OR
    (p_current_status = 'completed'   AND p_new_status = 'completed') -- idempotent
  ) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', p_current_status, p_new_status;
  END IF;
END;
$$;

-- 3. Assert car is available (not in an active test drive), with row lock
CREATE OR REPLACE FUNCTION public._assert_car_available(
  p_car_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM test_drives
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'in_progress'
    FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'Car is currently in use for another test drive';
  END IF;
END;
$$;

-- 4. Assert customer belongs to dealership
CREATE OR REPLACE FUNCTION public._assert_customer_belongs_to_dealership(
  p_customer_id UUID,
  p_dealership_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Customer not found or access denied';
  END IF;
END;
$$;

-- ─── PUBLIC COMMAND RPCs ─────────────────────────────────────

-- 1. schedule_test_drive
CREATE OR REPLACE FUNCTION public.schedule_test_drive(
  p_customer_id UUID,
  p_car_id UUID,
  p_test_drive_date TIMESTAMPTZ,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_test_drive_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_customer_belongs_to_dealership(p_customer_id, v_dealership_id);
  PERFORM _assert_car_available(p_car_id, v_dealership_id);

  INSERT INTO test_drives (
    dealership_id, customer_id, car_id,
    test_drive_date, notes,
    status, created_by
  ) VALUES (
    v_dealership_id, p_customer_id, p_car_id,
    p_test_drive_date, p_notes,
    'scheduled', v_user_id
  )
  RETURNING id INTO v_test_drive_id;

  PERFORM log_activity(
    'create', 'test_drive', v_test_drive_id,
    p_customer_id, p_car_id, 'Test drive scheduled'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$$;

-- 2. reschedule_test_drive
CREATE OR REPLACE FUNCTION public.reschedule_test_drive(
  p_test_drive_id UUID,
  p_test_drive_date TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  IF v_current_status != 'scheduled' THEN
    RAISE EXCEPTION 'Can only reschedule a scheduled test drive (current: %)', v_current_status;
  END IF;

  UPDATE test_drives
     SET test_drive_date = p_test_drive_date,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'update', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive rescheduled'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'rescheduled');
END;
$$;

-- 3. cancel_test_drive
CREATE OR REPLACE FUNCTION public.cancel_test_drive(
  p_test_drive_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'cancelled');

  UPDATE test_drives
     SET status = 'cancelled',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'cancel', 'test_drive', p_test_drive_id,
    NULL, NULL, COALESCE('Cancelled: ' || p_reason, 'Test drive cancelled')
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'cancelled');
END;
$$;

-- 4. check_in_test_drive
CREATE OR REPLACE FUNCTION public.check_in_test_drive(
  p_test_drive_id UUID,
  p_test_drive_km_start INTEGER,
  p_test_drive_checklist JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'in_progress');

  UPDATE test_drives
     SET status = 'in_progress',
         test_drive_km_start = p_test_drive_km_start,
         test_drive_checklist = p_test_drive_checklist,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'check_in', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive started (km: ' || p_test_drive_km_start || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'in_progress');
END;
$$;

-- 5. complete_test_drive
CREATE OR REPLACE FUNCTION public.complete_test_drive(
  p_test_drive_id UUID,
  p_test_drive_km_end INTEGER,
  p_customer_feedback TEXT DEFAULT NULL,
  p_test_drive_interested BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'completed');

  UPDATE test_drives
     SET status = 'completed',
         test_drive_km_end = p_test_drive_km_end,
         customer_feedback = p_customer_feedback,
         test_drive_interested = p_test_drive_interested,
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'complete', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive completed (km: ' || p_test_drive_km_end || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'completed');
END;
$$;

-- 6. no_show_test_drive
CREATE OR REPLACE FUNCTION public.no_show_test_drive(
  p_test_drive_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id;
  PERFORM _validate_test_drive_status_transition(v_current_status, 'no_show');

  UPDATE test_drives
     SET status = 'no_show',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'no_show', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive marked as no-show'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'no_show');
END;
$$;

-- 7. add_test_drive_note
-- NOTE: test_drive_notes uses `created_by` (not `user_id`)
CREATE OR REPLACE FUNCTION public.add_test_drive_note(
  p_test_drive_id UUID,
  p_content TEXT,
  p_note_type TEXT DEFAULT 'note'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_note_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  IF p_note_type NOT IN ('note', 'feedback') THEN
    RAISE EXCEPTION 'Invalid note_type: %. Must be note or feedback', p_note_type;
  END IF;

  INSERT INTO test_drive_notes (
    test_drive_id, dealership_id, created_by,
    content, note_type
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_user_id,
    p_content, p_note_type
  )
  RETURNING id INTO v_note_id;

  -- Touch parent updated_at
  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'create', 'test_drive_note', v_note_id,
    NULL, NULL, CASE p_note_type WHEN 'feedback' THEN 'Feedback added' ELSE 'Note added' END
  );

  RETURN jsonb_build_object('id', v_note_id, 'test_drive_id', p_test_drive_id);
END;
$$;

-- 8. report_test_drive_incident
-- NOTE: test_drive_incidents has no `severity` column.
-- It has: description, damage_zones, responsible_party, police_report_number,
--         insurance_policy_number, insurance_type, insurance_company, car_id (NOT NULL)
-- service_orders uses: client_request, internal_notes (not `description`)
-- This RPC creates the incident + auto-creates a service order atomically.
-- File uploads and extra fields (damage_zones, insurance, etc.) remain as
-- direct writes — they're simple field updates after creation, not business actions.
CREATE OR REPLACE FUNCTION public.report_test_drive_incident(
  p_test_drive_id UUID,
  p_description TEXT,
  p_responsible_party TEXT DEFAULT 'client',
  p_damage_zones TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_incident_id UUID;
  v_car_id UUID;
  v_customer_id UUID;
  v_service_order_id UUID;
  v_km_end INTEGER;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  IF p_responsible_party NOT IN ('client', 'agent', 'third_party') THEN
    RAISE EXCEPTION 'Invalid responsible_party: %', p_responsible_party;
  END IF;

  SELECT car_id, customer_id, test_drive_km_end
    INTO v_car_id, v_customer_id, v_km_end
    FROM test_drives WHERE id = p_test_drive_id;

  IF v_car_id IS NULL THEN
    RAISE EXCEPTION 'Test drive has no car assigned';
  END IF;

  -- Create incident record
  INSERT INTO test_drive_incidents (
    test_drive_id, dealership_id, car_id, reported_by,
    description, damage_zones, responsible_party
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_car_id, v_user_id,
    p_description, p_damage_zones, p_responsible_party
  )
  RETURNING id INTO v_incident_id;

  -- Auto-create service order (atomic — same transaction)
  INSERT INTO service_orders (
    dealership_id, car_id, customer_id, order_number,
    client_request, internal_notes,
    status, priority, km_at_reception, created_by
  ) VALUES (
    v_dealership_id, v_car_id, v_customer_id,
    'INC-' || to_char(now(), 'YYYYMMDD-HH24MISS'),
    'Incident test-drive: ' || p_description,
    'Zone afectate: ' || COALESCE(p_damage_zones, 'nespecificate') || '. Generat automat din test-drive.',
    'scheduled', 'normal', v_km_end, v_user_id
  )
  RETURNING id INTO v_service_order_id;

  -- Link service order to incident
  UPDATE test_drive_incidents
     SET service_order_id = v_service_order_id
   WHERE id = v_incident_id;

  -- Touch test drive updated_at
  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  -- Update car status to in_compliance (if not already)
  UPDATE cars SET status = 'in_compliance'
   WHERE id = v_car_id AND status != 'in_compliance';

  PERFORM log_activity(
    'incident', 'test_drive', p_test_drive_id,
    v_customer_id, v_car_id,
    'Incident reported: ' || LEFT(p_description, 100),
    jsonb_build_object('incident_id', v_incident_id, 'service_order_id', v_service_order_id)
  );

  RETURN jsonb_build_object(
    'incident_id', v_incident_id,
    'service_order_id', v_service_order_id,
    'test_drive_id', p_test_drive_id
  );
END;
$$;

-- ─── GRANTS ──────────────────────────────────────────────────

GRANT EXECUTE ON FUNCTION public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_test_drive(UUID, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_test_drive(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_in_test_drive(UUID, INTEGER, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_test_drive(UUID, INTEGER, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.no_show_test_drive(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_test_drive_note(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_test_drive_incident(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- Comments
COMMENT ON FUNCTION public.schedule_test_drive IS 'Create a scheduled test drive. Validates customer ownership and car availability.';
COMMENT ON FUNCTION public.reschedule_test_drive IS 'Change the date of a scheduled test drive. Only works on status=scheduled.';
COMMENT ON FUNCTION public.cancel_test_drive IS 'Cancel a test drive. Validates status transition.';
COMMENT ON FUNCTION public.check_in_test_drive IS 'Start a test drive (scheduled→in_progress). Records km_start and checklist.';
COMMENT ON FUNCTION public.complete_test_drive IS 'Complete a test drive (in_progress→completed). Records km_end, feedback, interest.';
COMMENT ON FUNCTION public.no_show_test_drive IS 'Mark a scheduled test drive as no-show.';
COMMENT ON FUNCTION public.add_test_drive_note IS 'Add a note or feedback to a test drive. Touches parent updated_at.';
COMMENT ON FUNCTION public.report_test_drive_incident IS 'Report an incident. Auto-creates service order and updates car status atomically.';
