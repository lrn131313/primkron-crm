-- ============================================================
-- Test Drive: make complete_test_drive's km_end optional + relax
-- the validator to permit ANY status transition (user-driven UX:
-- agents need to be able to recover/correct status freely).
--
-- Replaces the strict state-machine added in 20260425100000 +
-- 20260425110000 + the DB trigger from 20260425120000 — the user
-- explicitly requested any-to-any flexibility.
-- ============================================================

-- 1) Relax validator — accept any (current, new) pair.
CREATE OR REPLACE FUNCTION public._validate_test_drive_status_transition(
  p_current_status TEXT,
  p_new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  -- Permissive policy: agents can correct status freely.
  -- The state-machine RPCs still exist for typed call sites (cancel,
  -- no_show, complete) but no longer reject by transition.
  RETURN;
END;
$$;

-- 2) Drop the BEFORE-UPDATE trigger added in 20260425120000 — same
--    reason: any UPDATE on status is allowed.
DROP TRIGGER IF EXISTS test_drive_status_transition_check ON public.test_drives;
DROP FUNCTION IF EXISTS public._test_drive_status_transition_trigger();

-- 3) Make complete_test_drive's km_end optional (NULL passes through
--    untouched so the column keeps any value already there).
CREATE OR REPLACE FUNCTION public.complete_test_drive(
  p_test_drive_id UUID,
  p_test_drive_km_end INTEGER DEFAULT NULL,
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

  UPDATE test_drives
     SET status = 'completed',
         test_drive_km_end = COALESCE(p_test_drive_km_end, test_drive_km_end),
         customer_feedback = COALESCE(p_customer_feedback, customer_feedback),
         test_drive_interested = COALESCE(p_test_drive_interested, test_drive_interested),
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'complete', 'test_drive', p_test_drive_id,
    NULL, NULL,
    CASE
      WHEN p_test_drive_km_end IS NOT NULL
        THEN 'Test drive actualizat: Finalizat (KM final: ' || p_test_drive_km_end || ')'
      ELSE 'Test drive actualizat: Finalizat'
    END
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'completed');
END;
$$;

GRANT EXECUTE ON FUNCTION public.complete_test_drive(UUID, INTEGER, TEXT, BOOLEAN) TO authenticated;

COMMENT ON FUNCTION public.complete_test_drive IS
  'Mark a test drive as completed. KM final, feedback and interest are optional — pass NULL to leave the column untouched.';

COMMENT ON FUNCTION public._validate_test_drive_status_transition IS
  'No-op (kept for backwards compatibility with RPCs that still PERFORM it). Status transitions are now permissive — agent can move freely between any statuses.';
