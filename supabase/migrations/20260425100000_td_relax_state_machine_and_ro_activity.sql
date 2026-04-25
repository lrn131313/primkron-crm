-- ============================================================
-- Test Drive: relax state-machine (allow uncancel / un-no-show)
-- + translate activity log copy to Romanian (INV-39 format)
-- ============================================================

-- 1. Relax status state-machine to permit recovery transitions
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
    (p_current_status = 'completed'   AND p_new_status = 'completed') OR -- idempotent
    (p_current_status = 'cancelled'   AND p_new_status IN ('cancelled', 'scheduled')) OR
    (p_current_status = 'no_show'     AND p_new_status IN ('no_show', 'scheduled'))
  ) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', p_current_status, p_new_status;
  END IF;
END;
$$;

-- 2. cancel_test_drive — RO activity copy (INV-39)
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
    NULL, NULL,
    CASE
      WHEN p_reason IS NOT NULL AND TRIM(p_reason) <> ''
        THEN 'Test drive actualizat: Anulat — ' || p_reason
      ELSE 'Test drive actualizat: Anulat'
    END
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'cancelled');
END;
$$;

-- 3. no_show_test_drive — RO activity copy (INV-39)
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
    NULL, NULL, 'Test drive actualizat: Neprezentat'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'no_show');
END;
$$;

-- 4. reschedule_test_drive — RO activity copy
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
    NULL, NULL, 'Test drive reprogramat'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'rescheduled');
END;
$$;

-- 5. schedule_test_drive — RO activity copy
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
    p_customer_id, p_car_id, 'Test drive programat'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$$;

-- 6. check_in_test_drive — RO activity copy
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
    NULL, NULL,
    'Test drive actualizat: În desfășurare (KM start: ' || p_test_drive_km_start || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'in_progress');
END;
$$;

-- 7. complete_test_drive — RO activity copy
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
    NULL, NULL,
    'Test drive actualizat: Finalizat (KM final: ' || p_test_drive_km_end || ')'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'completed');
END;
$$;

-- 8. add_test_drive_note — RO activity copy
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

  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'create', 'test_drive_note', v_note_id,
    NULL, NULL,
    CASE p_note_type WHEN 'feedback' THEN 'Feedback adăugat' ELSE 'Notă adăugată' END
  );

  RETURN jsonb_build_object('id', v_note_id, 'test_drive_id', p_test_drive_id);
END;
$$;

-- 9. report_test_drive_incident — RO activity copy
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

  INSERT INTO test_drive_incidents (
    test_drive_id, dealership_id, car_id, reported_by,
    description, damage_zones, responsible_party
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_car_id, v_user_id,
    p_description, p_damage_zones, p_responsible_party
  )
  RETURNING id INTO v_incident_id;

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

  UPDATE test_drive_incidents
     SET service_order_id = v_service_order_id
   WHERE id = v_incident_id;

  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  UPDATE cars SET status = 'in_compliance'
   WHERE id = v_car_id AND status != 'in_compliance';

  PERFORM log_activity(
    'incident', 'test_drive', p_test_drive_id,
    v_customer_id, v_car_id,
    'Incident raportat: ' || LEFT(p_description, 100),
    jsonb_build_object('incident_id', v_incident_id, 'service_order_id', v_service_order_id)
  );

  RETURN jsonb_build_object(
    'incident_id', v_incident_id,
    'service_order_id', v_service_order_id,
    'test_drive_id', p_test_drive_id
  );
END;
$$;

-- 10. create_or_replace_test_drive — RO activity copy (INV-39 already-RO,
--     just normalize replacement-cancellation phrasing)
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

  IF p_car_id IS NULL THEN
    RAISE EXCEPTION 'TD_CAR_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF p_assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = p_assigned_agent_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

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

    UPDATE test_drives
    SET status = 'cancelled',
        notes = COALESCE(notes, '') || E'\n[Anulat automat — înlocuit cu test drive nou]',
        updated_at = NOW()
    WHERE id = v_existing.id;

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
      'Test drive actualizat: Anulat (înlocuit automat)'
    FROM profiles p WHERE p.id = v_caller_id;
  END IF;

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

  IF p_notes IS NOT NULL AND TRIM(p_notes) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_notes), 'note');
  END IF;

  IF p_customer_feedback IS NOT NULL AND TRIM(p_customer_feedback) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_customer_feedback), 'feedback');
  END IF;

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
      THEN 'Test drive programat (înlocuiește un test drive anterior)'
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
