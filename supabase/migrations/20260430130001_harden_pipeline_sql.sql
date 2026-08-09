-- =============================================================================
-- PIPE-S7, S8, S9 + PIPE-T1 — pure SQL hardening for pipeline-adjacent
-- triggers (search_path lock + won_to_sale stage-rename source-drift sync).
--
-- Slice 2 of 4 in the Pipeline audit. Each function in this migration is
-- touched at most once across all slices — `pipeline_update_deal`,
-- `_pipeline_activity_log_trigger`, and `record_deal_stage_transition`
-- pick up their search_path bumps in Slice 3 alongside their logic fixes
-- (PIPE-X1, A1, A2) so we don't write the same body twice.
--
-- Vector recap (from MSG-SQL-1 / CUST-S1):
--   `SET search_path = public` without `pg_temp` last is exposed to
--   pg_temp implicit-first hijack. The canonical fix is
--   `SET search_path = public, pg_temp` + schema-qualified relations and
--   builtins. The gold-standard alternative is `SET search_path = ''`
--   (used by `fn_gamification_streak_trigger`, 20260322240000) which
--   forces qualification of everything; we use the `public, pg_temp`
--   variant here because the bodies already expect `public` to resolve
--   table refs.
--
-- Drift fix:
--   PIPE-T1 — `trg_pipeline_won_to_sale` was hand-patched on the live DB
--   from `closed_won` to `castigat` after the 20260302210000 stage rename.
--   The migration source still says `closed_won`, so a fresh deploy
--   would silently break the auto-create-sale feature on test/staging/DR.
--   This migration drops and recreates the trigger with `castigat` so the
--   migration history matches the live state.
-- =============================================================================

-- ── PIPE-S7: _pipeline_stage_transition_trigger — pin search_path ───────────
--
-- This is the BEFORE UPDATE OF stage trigger that calls into
-- _validate_pipeline_stage_transition (which gets its own search_path in
-- Slice 1). It runs as INVOKER and only references public-qualified
-- objects, but the canonical pattern still pins `public, pg_temp` so a
-- caller's hostile session-scoped search_path can't bend resolution.
-- Body otherwise identical to 20260427100000:75-92.

CREATE OR REPLACE FUNCTION public._pipeline_stage_transition_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.stage IS DISTINCT FROM OLD.stage THEN
    PERFORM public._validate_pipeline_stage_transition(
      NEW.id,
      NEW.dealership_id,
      OLD.stage,
      NEW.stage,
      NEW.customer_id,
      NEW.car_id
    );
  END IF;
  RETURN NEW;
END;
$$;

-- ── PIPE-S9: validate_pipeline_probability — pin search_path ────────────────
--
-- Trivial SECURITY DEFINER function. Body has no relation reads so the
-- realistic blast radius is narrow, but consistency with the rest of the
-- pipeline DEFINERs matters. Body otherwise identical to
-- 20260203134728:342-350.

CREATE OR REPLACE FUNCTION public.validate_pipeline_probability()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.probability_percentage IS NOT NULL AND
     (NEW.probability_percentage < 0 OR NEW.probability_percentage > 100) THEN
    RAISE EXCEPTION 'Probabilitatea trebuie să fie între 0 și 100';
  END IF;
  RETURN NEW;
END;
$$;

-- ── PIPE-S8 + PIPE-T1: fn_pipeline_won_to_sale — search_path + stage sync ───
--
-- Two fixes bundled because they both need the function to be redeclared:
-- (1) bump search_path to `public, pg_temp` and schema-qualify the
-- `dealerships`/`sales` reads. (2) The trigger's WHEN clause was
-- hand-patched on the live DB from `closed_won` to `castigat` after the
-- 20260302210000 rename; the source still said `closed_won` (PIPE-T1),
-- so this migration drops and recreates the trigger with the correct
-- WHEN clause to align the source with the live state.
--
-- Body is otherwise identical to 20260316010000:63-87 (the latest version
-- of fn_pipeline_won_to_sale in the codebase — 20260316060000 and
-- 20260327120000 both `CREATE OR REPLACE` it, but 20260327120000 has the
-- last-touched body that lives on prod, which we re-instate here verbatim
-- minus the search_path / qualification updates).
--
-- IMPORTANT: PIPE-S5 already provides FK-ownership validation at the
-- sales_pipeline write layer via `_sales_pipeline_validate_fk_ownership`
-- (Slice 1). By the time fn_pipeline_won_to_sale fires (AFTER UPDATE
-- WHEN stage = 'castigat'), the sales_pipeline row's customer_id /
-- car_id / assigned_to are already proven to belong to NEW.dealership_id.
-- So the INSERT into sales is safe — no additional EXISTS check needed
-- here. Conditional dealerships-active check kept as-is.

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Tenant guard: verify dealership_id is a real dealership before insert.
  IF NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = NEW.dealership_id
  ) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %',
      NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  INSERT INTO public.sales (
    dealership_id, pipeline_deal_id, car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.id, NEW.car_id, NEW.customer_id, NEW.assigned_to,
    COALESCE(NEW.expected_price, 0), NOW()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_pipeline_won_to_sale ON public.sales_pipeline;
CREATE TRIGGER trg_pipeline_won_to_sale
  AFTER UPDATE ON public.sales_pipeline
  FOR EACH ROW
  WHEN (NEW.stage = 'castigat' AND OLD.stage IS DISTINCT FROM 'castigat')
  EXECUTE FUNCTION public.fn_pipeline_won_to_sale();

COMMENT ON TRIGGER trg_pipeline_won_to_sale ON public.sales_pipeline IS
  'PIPE-T1: fires when a deal transitions INTO castigat — auto-creates a sales row. Stage value previously was closed_won (pre-20260302210000 rename), corrected here to align source with live DB. FK ownership of NEW.customer_id/car_id/assigned_to is enforced by sales_pipeline_validate_fk_ownership (Slice 1) BEFORE this AFTER trigger fires.';

NOTIFY pgrst, 'reload schema';
