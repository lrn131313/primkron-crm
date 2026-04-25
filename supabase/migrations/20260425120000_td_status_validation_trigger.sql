-- ============================================================
-- Test Drive: enforce state-machine validation at the DB level
-- on EVERY UPDATE of test_drives.status — not just the RPC paths.
-- Prevents direct REST UPDATE from bypassing the validator.
-- INV-55 hardening: trust the database, not the client.
-- ============================================================

CREATE OR REPLACE FUNCTION public._test_drive_status_transition_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Only validate when status actually changes
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM public._validate_test_drive_status_transition(OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS test_drive_status_transition_check ON public.test_drives;

CREATE TRIGGER test_drive_status_transition_check
  BEFORE UPDATE OF status ON public.test_drives
  FOR EACH ROW
  EXECUTE FUNCTION public._test_drive_status_transition_trigger();

COMMENT ON TRIGGER test_drive_status_transition_check ON public.test_drives IS
  'Validates status transitions via _validate_test_drive_status_transition on every UPDATE, including direct REST writes that bypass the cancel/no_show/reschedule/start/complete RPCs.';
