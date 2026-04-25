-- ============================================================
-- Test Drive: extend schedule_test_drive RPC to write notes +
-- customer_feedback into test_drive_notes table atomically.
--
-- Before: client called schedule_test_drive then add_test_drive_note
-- twice as separate requests — partial failure left a TD without
-- its initial notes (S3.6).
-- ============================================================

CREATE OR REPLACE FUNCTION public.schedule_test_drive(
  p_customer_id UUID,
  p_car_id UUID,
  p_test_drive_date TIMESTAMPTZ,
  p_notes TEXT DEFAULT NULL,
  p_customer_feedback TEXT DEFAULT NULL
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

  -- Insert initial note + feedback into test_drive_notes atomically.
  -- If either insert fails, the whole RPC rolls back (transaction safety).
  IF p_notes IS NOT NULL AND length(trim(p_notes)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_notes), 'note', v_user_id);
  END IF;

  IF p_customer_feedback IS NOT NULL AND length(trim(p_customer_feedback)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_customer_feedback), 'feedback', v_user_id);
  END IF;

  PERFORM log_activity(
    'create', 'test_drive', v_test_drive_id,
    p_customer_id, p_car_id, 'Test drive programat'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$$;

GRANT EXECUTE ON FUNCTION public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT) TO authenticated;

-- Drop the old 4-arg variant — callers must use the new signature.
DROP FUNCTION IF EXISTS public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT);

COMMENT ON FUNCTION public.schedule_test_drive(UUID, UUID, TIMESTAMPTZ, TEXT, TEXT) IS
  'Atomically schedule a test drive AND insert initial note + feedback rows into test_drive_notes.';
