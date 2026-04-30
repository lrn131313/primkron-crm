-- ────────────────────────────────────────────────────────────────────────────
-- Pipeline polish — Slice 5b
-- ────────────────────────────────────────────────────────────────────────────
--
-- 1. DROP `deal_stage_history` table + trigger + companion function.
--
--    The Parcurs detail tab was removed in commit `611a542` (2026-04-30) when
--    the user noted it duplicates Activitate. After that, no UI consumer reads
--    `deal_stage_history` anymore — every stage change is already captured in
--    `activity_log` via `_pipeline_activity_log_trigger`. Keeping the table
--    around just costs INSERT cycles + storage on every stage flip without any
--    consumer, so we drop the whole pipeline (table + trigger + function).
--
-- 2. Improve `_pipeline_activity_log_trigger` exception handler to surface
--    SQLSTATE alongside SQLERRM, so Supabase log forwarding to Sentry can
--    group errors by code rather than free-text only. Closes PIPE-A3 (LOW
--    observability nit from the audit register).
--
--    Body kept identical to live v2 from migration 20260430140000 — only the
--    final RAISE WARNING line is changed, everything else is byte-equivalent.
-- ────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── 1. Drop deal_stage_history (no UI consumer) ─────────────────────────────

DROP TRIGGER IF EXISTS trg_deal_stage_transition ON public.sales_pipeline;
DROP FUNCTION IF EXISTS public.record_deal_stage_transition() CASCADE;
DROP TABLE IF EXISTS public.deal_stage_history CASCADE;

-- ── 2. Sentry-readable activity-log exception handler ──────────────────────

CREATE OR REPLACE FUNCTION public._pipeline_activity_log_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_action_type TEXT;
  v_description TEXT;
  v_metadata JSONB := NULL;
  v_old_stage TEXT;
  v_new_stage TEXT;
  v_stage_label TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(p.full_name, 'Utilizator')
    INTO v_user_name
    FROM public.profiles p
   WHERE p.id = v_user_id;

  IF TG_OP = 'INSERT' THEN
    v_action_type := 'deal_created';
    v_description := 'Oportunitate creată: ' || COALESCE(NEW.deal_name, '');
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      v_action_type := 'deal_deleted';
      v_description := 'Oportunitate ștearsă: ' || COALESCE(OLD.deal_name, '');
    ELSIF OLD.stage IS DISTINCT FROM NEW.stage THEN
      v_action_type := 'deal_stage_changed';
      v_old_stage := COALESCE(OLD.stage, 'necunoscut');
      v_new_stage := COALESCE(NEW.stage, 'necunoscut');
      v_stage_label := CASE v_new_stage
        WHEN 'nou' THEN 'Nou'
        WHEN 'contactat' THEN 'Contactat'
        WHEN 'interesat' THEN 'Interesat'
        WHEN 'oferta_trimisa' THEN 'Ofertă trimisă'
        WHEN 'negociere' THEN 'Negociere'
        WHEN 'castigat' THEN 'Câștigat'
        WHEN 'pierdut' THEN 'Pierdut'
        ELSE v_new_stage
      END;
      v_description := 'Oportunitate actualizată: ' || v_stage_label;
      v_metadata := jsonb_build_object('old_stage', v_old_stage, 'new_stage', v_new_stage);
    -- PIPE-A1: branch_id added to the diff tuple. v1 had 11 columns; this
    -- has 12. A user-meaningful branch change now produces a deal_updated
    -- activity row instead of being silently dropped.
    ELSIF (NEW.deal_name, NEW.expected_price, NEW.probability_percentage,
           NEW.notes, NEW.source, NEW.priority, NEW.customer_id, NEW.car_id,
           NEW.assigned_to, NEW.follow_up_date, NEW.loss_reason, NEW.branch_id)
       IS DISTINCT FROM
          (OLD.deal_name, OLD.expected_price, OLD.probability_percentage,
           OLD.notes, OLD.source, OLD.priority, OLD.customer_id, OLD.car_id,
           OLD.assigned_to, OLD.follow_up_date, OLD.loss_reason, OLD.branch_id)
    THEN
      v_action_type := 'deal_updated';
      v_description := 'Oportunitate actualizată: ' || COALESCE(NEW.deal_name, '');
    ELSE
      RETURN NEW;
    END IF;
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  BEGIN
    INSERT INTO public.activity_log (
      dealership_id, user_id, user_name,
      action_type, entity_type, entity_id,
      customer_id, car_id,
      description, metadata
    ) VALUES (
      COALESCE(NEW.dealership_id, OLD.dealership_id),
      v_user_id,
      v_user_name,
      v_action_type,
      'sales_pipeline',
      COALESCE(NEW.id, OLD.id),
      COALESCE(NEW.customer_id, OLD.customer_id),
      COALESCE(NEW.car_id, OLD.car_id),
      v_description,
      v_metadata
    );
  EXCEPTION WHEN OTHERS THEN
    -- PIPE-A3: surface SQLSTATE alongside SQLERRM so Supabase → Sentry log
    -- forwarders can group errors by code instead of matching free-text.
    -- Trigger MUST NOT fail the parent UPDATE — swallow but loudly.
    RAISE WARNING 'pipeline activity log insert failed [SQLSTATE=%]: %', SQLSTATE, SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

COMMIT;
