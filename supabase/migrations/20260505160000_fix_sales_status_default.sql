-- =====================================================================
-- Fix: sales.status DEFAULT was left at the legacy value `waiting_payment`
-- when migration 20260501190000_vanzari_slice6_legacy_status_cleanup.sql
-- tightened `sales_status_check` to remove that value from the allowed
-- set. Result: any INSERT into `sales` that didn't pass an explicit
-- `status` failed with check_violation (SQLSTATE 23514). The cascade
-- trigger `fn_pipeline_won_to_sale` (fires on pipeline → `castigat`)
-- omits status from its INSERT, so the cascade — and downstream the
-- `apply_sold_car_cascade` RPC + the contracts `draft → signed` flow —
-- has been failing on every signed transition since 2026-05-01.
--
-- Surfaced during D-U6 Slice 4d browser verification on 2026-05-05.
--
-- Fix: change DEFAULT to `'castigat'` (the canonical "just-won" state in
-- the new vocabulary). Matches the semantic intent of the trigger that
-- triggered the discovery — when the pipeline lands on `castigat`, the
-- newly synthesised sale row is also in the just-won state.
-- =====================================================================

BEGIN;

ALTER TABLE public.sales
  ALTER COLUMN status SET DEFAULT 'castigat'::text;

COMMIT;
