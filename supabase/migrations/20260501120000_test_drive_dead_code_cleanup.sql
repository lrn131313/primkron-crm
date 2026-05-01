-- ============================================================================
-- Test Drive Slice 2 — Drop dead code (audit 2026-05-01)
-- ============================================================================
--
--  TD-X4 [CRIT]   `check_in_test_drive` RPC was a runtime crash:
--                 it set `status='in_progress'` but the live CHECK
--                 constraint excluded `'in_progress'`. User confirmed
--                 there is no UI consumer (no "check-in" button in the
--                 product). DROP the RPC + remove `'in_progress'` from
--                 the partial unique index predicate.
--
--  TD-X3 [HIGH]   `'incident'` was in the status CHECK constraint but
--                 NO RPC writes it — `report_test_drive_incident`
--                 leaves TD status alone (per product flow: incident
--                 = separate row in test_drive_incidents + service order).
--                 Remove from CHECK to eliminate the dead status option.
--
--  TD-D1 [MED]    `get_active_td_for_car` RPC has no UI consumer
--                 (only `get_active_test_drive_for_car` is used).
--                 Drop the orphaned function.
-- ============================================================================

BEGIN;

-- ── 1. Drop check_in_test_drive RPC (TD-X4) ────────────────────────────────

DROP FUNCTION IF EXISTS public.check_in_test_drive(uuid, integer, jsonb);
DROP FUNCTION IF EXISTS public.check_in_test_drive(uuid, integer);

-- ── 2. Drop get_active_td_for_car RPC (TD-D1) ──────────────────────────────

DROP FUNCTION IF EXISTS public.get_active_td_for_car(uuid);

-- ── 3. Remove 'incident' + 'in_progress' from status CHECK (TD-X3 + X4) ────

ALTER TABLE public.test_drives DROP CONSTRAINT IF EXISTS test_drives_status_check;

ALTER TABLE public.test_drives ADD CONSTRAINT test_drives_status_check
  CHECK (status = ANY (ARRAY['scheduled'::text, 'completed'::text, 'cancelled'::text, 'no_show'::text]));

-- ── 4. Update partial unique index predicate (TD-X4) ───────────────────────
-- Was: WHERE car_id IS NOT NULL AND status IN ('scheduled', 'in_progress')
-- Now: WHERE car_id IS NOT NULL AND status = 'scheduled'
-- (only 'scheduled' is now a legal active state; 'in_progress' is gone)

DROP INDEX IF EXISTS public.ux_test_drives_one_active_per_car;

CREATE UNIQUE INDEX ux_test_drives_one_active_per_car
  ON public.test_drives (dealership_id, car_id)
  WHERE car_id IS NOT NULL AND status = 'scheduled';

COMMIT;
