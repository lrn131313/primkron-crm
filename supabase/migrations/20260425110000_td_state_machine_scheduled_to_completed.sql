-- ============================================================
-- Test Drive: allow scheduled → completed shortcut at the DB level
-- (UX feature: the "Finalizează" primary action on a scheduled TD).
-- Aligns the DB validator with the client state-machine in
-- src/lib/testDriveStateMachine.ts (single source of truth).
-- ============================================================

CREATE OR REPLACE FUNCTION public._validate_test_drive_status_transition(
  p_current_status TEXT,
  p_new_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT (
    (p_current_status = 'scheduled'   AND p_new_status IN ('in_progress', 'completed', 'cancelled', 'no_show')) OR
    (p_current_status = 'in_progress' AND p_new_status IN ('completed', 'cancelled')) OR
    (p_current_status = 'completed'   AND p_new_status = 'completed') OR -- idempotent
    (p_current_status = 'cancelled'   AND p_new_status IN ('cancelled', 'scheduled')) OR
    (p_current_status = 'no_show'     AND p_new_status IN ('no_show', 'scheduled'))
  ) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', p_current_status, p_new_status;
  END IF;
END;
$$;
