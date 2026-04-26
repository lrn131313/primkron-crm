-- ============================================================================
-- Fix deal_stage_history wiring
--
-- Problem: 20260328100002_deal_stage_history.sql wired the FK + trigger to
-- public.sales (a sale's lifecycle) instead of public.sales_pipeline (a deal's
-- stage). The Pipeline mutations only update sales_pipeline.stage; they never
-- touch sales.status on the matching row, so no rows were ever recorded.
-- The Parcurs tab on every deal detail page rendered empty as a result.
--
-- Fix: drop the trigger from sales, repoint the FK to sales_pipeline, recreate
-- the trigger function to read OLD.stage / NEW.stage, attach it to
-- sales_pipeline, and backfill one entry per existing pipeline deal so the
-- Parcurs tab shows the current stage immediately.
-- ============================================================================

BEGIN;

-- 1. Drop the trigger that fired on sales.status
DROP TRIGGER IF EXISTS trg_deal_stage_transition ON public.sales;

-- 2. Existing rows reference sales.id with sale lifecycle status values
-- (pending/in_progress/delivered/cancelled), not pipeline stages
-- (nou/contactat/.../castigat). Wrong-shape data — discard.
TRUNCATE TABLE public.deal_stage_history;

-- 3. Repoint the FK to sales_pipeline
ALTER TABLE public.deal_stage_history
  DROP CONSTRAINT IF EXISTS deal_stage_history_deal_id_fkey;

ALTER TABLE public.deal_stage_history
  ADD CONSTRAINT deal_stage_history_deal_id_fkey
  FOREIGN KEY (deal_id)
  REFERENCES public.sales_pipeline(id)
  ON DELETE CASCADE;

-- 4. Replace the trigger function: read OLD.stage / NEW.stage
CREATE OR REPLACE FUNCTION public.record_deal_stage_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Close previous open entry for this deal (matched by stage to be precise)
  UPDATE public.deal_stage_history
     SET exited_at = now()
   WHERE deal_id = NEW.id
     AND exited_at IS NULL
     AND stage = OLD.stage;

  -- Insert new stage entry
  INSERT INTO public.deal_stage_history (deal_id, stage, entered_at, changed_by, dealership_id)
  VALUES (NEW.id, NEW.stage, now(), auth.uid(), NEW.dealership_id);

  RETURN NEW;
END;
$$;

-- 5. Attach the trigger to sales_pipeline.stage
CREATE TRIGGER trg_deal_stage_transition
  AFTER UPDATE OF stage ON public.sales_pipeline
  FOR EACH ROW
  WHEN (OLD.stage IS DISTINCT FROM NEW.stage)
  EXECUTE FUNCTION public.record_deal_stage_transition();

-- 6. Backfill: one open entry per live pipeline deal so the Parcurs tab
-- renders the current stage immediately without waiting for the next change
INSERT INTO public.deal_stage_history (deal_id, stage, entered_at, changed_by, dealership_id)
SELECT id, stage, COALESCE(stage_changed_at, created_at), NULL, dealership_id
  FROM public.sales_pipeline
 WHERE deleted_at IS NULL
   AND stage IS NOT NULL;

COMMIT;
