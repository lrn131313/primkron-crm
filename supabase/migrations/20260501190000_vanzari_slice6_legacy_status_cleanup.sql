-- Vanzari (Sales) audit — Slice 6 (legacy status enum cleanup)
--
-- Closes:
--   V-M17 LOW — `sales.status` CHECK constraint still allowed the
--               pre-2026 enum values (waiting_payment, preparation,
--               documents, ready, delivered, cancelled). UI hides them
--               from the picker but old rows + future API writes could
--               re-introduce them. Migrate live rows to the new flow,
--               then drop the legacy values from the CHECK constraint.
--
-- Mapping (per audit plan):
--   waiting_payment → castigat
--   preparation     → pregatire_livrare
--   documents       → pregatire_livrare
--   ready           → pregatire_livrare
--   delivered       → livrat
--   cancelled       → pierdut
--
-- Snapshot 2026-05-01 (from `SELECT status, count(*) FROM sales WHERE deleted_at IS NULL`):
--   waiting_payment: 3
--   ready:           2
--   delivered:       1
--   (preparation / documents / cancelled: 0)
--
-- The data move is done before the constraint is recreated, otherwise the
-- update would have nothing valid to land on.

BEGIN;

-- =====================================================================
-- 1) Migrate legacy enum values to the canonical post-2026 flow.
-- =====================================================================

UPDATE public.sales
   SET status = CASE status
     WHEN 'waiting_payment' THEN 'castigat'
     WHEN 'preparation'     THEN 'pregatire_livrare'
     WHEN 'documents'       THEN 'pregatire_livrare'
     WHEN 'ready'           THEN 'pregatire_livrare'
     WHEN 'delivered'       THEN 'livrat'
     WHEN 'cancelled'       THEN 'pierdut'
     ELSE status
   END
 WHERE status IN ('waiting_payment', 'preparation', 'documents',
                  'ready', 'delivered', 'cancelled');

-- pierdut requires lost_reason (chk_lost_reason_required); fill any rows
-- that flipped from 'cancelled' so the new constraint check can pass.
UPDATE public.sales
   SET lost_reason = COALESCE(lost_reason, 'alt_motiv')
 WHERE status = 'pierdut'
   AND lost_reason IS NULL;

-- =====================================================================
-- 2) Tighten sales_status_check to the new vocabulary only.
-- =====================================================================

ALTER TABLE public.sales DROP CONSTRAINT IF EXISTS sales_status_check;
ALTER TABLE public.sales
  ADD CONSTRAINT sales_status_check
  CHECK (status = ANY (ARRAY[
    'prospect'::text,
    'calificat'::text,
    'oferta'::text,
    'negociere'::text,
    'castigat'::text,
    'pregatire_livrare'::text,
    'livrat'::text,
    'pierdut'::text
  ]));

COMMIT;
