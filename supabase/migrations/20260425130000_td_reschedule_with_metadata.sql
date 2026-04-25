-- ============================================================
-- Test Drive: extend reschedule_test_drive RPC to:
--   1. Accept optional route + duration (metadata that the
--      reschedule dialog already collects).
--   2. Accept reschedule from cancelled / no_show — the relaxed
--      state machine (20260425100000) already allows
--      cancelled→scheduled and no_show→scheduled.
--   3. Use Romanian activity copy aligned with INV-39.
-- ============================================================

CREATE OR REPLACE FUNCTION public.reschedule_test_drive(
  p_test_drive_id UUID,
  p_test_drive_date TIMESTAMPTZ,
  p_test_drive_route TEXT DEFAULT NULL,
  p_test_drive_duration INTEGER DEFAULT NULL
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

  -- Allow reschedule from scheduled (vanilla) and cancelled/no_show (recovery).
  -- For cancelled/no_show, transition back to scheduled — validator already
  -- accepts these flows so the trigger added in 20260425120000 stays happy.
  IF v_current_status = 'scheduled' THEN
    UPDATE test_drives
       SET test_drive_date = p_test_drive_date,
           test_drive_route = COALESCE(p_test_drive_route, test_drive_route),
           test_drive_duration = COALESCE(p_test_drive_duration, test_drive_duration),
           updated_at = NOW()
     WHERE id = p_test_drive_id;
  ELSIF v_current_status IN ('cancelled', 'no_show') THEN
    PERFORM _validate_test_drive_status_transition(v_current_status, 'scheduled');
    UPDATE test_drives
       SET status = 'scheduled',
           test_drive_date = p_test_drive_date,
           test_drive_route = COALESCE(p_test_drive_route, test_drive_route),
           test_drive_duration = COALESCE(p_test_drive_duration, test_drive_duration),
           updated_at = NOW()
     WHERE id = p_test_drive_id;
  ELSE
    RAISE EXCEPTION 'Can only reschedule a scheduled, cancelled, or no_show test drive (current: %)', v_current_status;
  END IF;

  PERFORM log_activity(
    'rescheduled', 'test_drive', p_test_drive_id,
    NULL, NULL,
    'Test drive actualizat: Reprogramat pentru ' || to_char(p_test_drive_date, 'DD.MM.YYYY HH24:MI')
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'scheduled');
END;
$$;

GRANT EXECUTE ON FUNCTION public.reschedule_test_drive(UUID, TIMESTAMPTZ, TEXT, INTEGER) TO authenticated;

-- Drop the old 2-arg variant — callers must use the new signature.
DROP FUNCTION IF EXISTS public.reschedule_test_drive(UUID, TIMESTAMPTZ);

COMMENT ON FUNCTION public.reschedule_test_drive(UUID, TIMESTAMPTZ, TEXT, INTEGER) IS
  'Reschedule a test drive to a new date. Optionally updates route/duration. Allows recovery from cancelled/no_show by transitioning back to scheduled.';
