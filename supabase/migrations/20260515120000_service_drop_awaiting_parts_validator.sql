-- =============================================================================
-- Service: drop `awaiting_parts` branches from the status-transition validator.
--
-- Background:
--   * `awaiting_parts` was removed from the DB in March (migration
--     20260311100000_remove_urgent_priority_and_awaiting_parts.sql):
--       - Existing rows backfilled: UPDATE service_orders
--                                   SET status='scheduled'
--                                   WHERE status='awaiting_parts'.
--       - service_orders_status_check tightened to
--         ('scheduled','in_service','completed','cancelled').
--     The column-level CHECK constraint has rejected `awaiting_parts` since.
--
--   * The May audit (20260514220000_service_security_hardening.sql)
--     accidentally re-introduced `awaiting_parts` branches in
--     `_validate_service_status_transition`. Those branches are unreachable
--     (CHECK constraint rejects `awaiting_parts` before the trigger fires),
--     so this is hygiene rather than a bug fix — but the dead code drifts
--     against the app-side enum/labels which assume the status no longer
--     exists.
--
-- Recreates the function with the canonical 4-status matrix:
--   scheduled  → in_service, cancelled
--   in_service → completed, cancelled
--   completed  → in_service  (reopen)
--   cancelled  → scheduled   (reopen)
-- =============================================================================

CREATE OR REPLACE FUNCTION public._validate_service_status_transition(
  p_old text,
  p_new text
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_old = p_new THEN
    RETURN TRUE;
  END IF;
  RETURN CASE p_old
    WHEN 'scheduled'  THEN p_new IN ('in_service','cancelled')
    WHEN 'in_service' THEN p_new IN ('completed','cancelled')
    WHEN 'completed'  THEN p_new IN ('in_service')
    WHEN 'cancelled'  THEN p_new IN ('scheduled')
    ELSE FALSE
  END;
END;
$$;
