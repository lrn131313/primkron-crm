-- ============================================================================
-- Pipeline: enforce state-machine + won-deal sale/contract guard at the DB
-- level so direct REST UPDATE cannot bypass the client-side useUpdateStage
-- mutation. INV-55 hardening: trust the database, not the client.
--
-- Pipeline stage transitions are mostly permissive (drag-drop UX), with one
-- hard rule: a deal in 'castigat' that has a linked sale or signed contract
-- cannot be moved to any other stage. The client raises a friendly error
-- first; this trigger ensures the rule holds even if a malicious client
-- (curl with the user's JWT, etc.) bypasses the UI.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._validate_pipeline_stage_transition(
  p_deal_id UUID,
  p_dealership_id UUID,
  p_old_stage TEXT,
  p_new_stage TEXT,
  p_customer_id UUID,
  p_car_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_sale BOOLEAN;
  v_has_contract BOOLEAN;
BEGIN
  -- Validate the new stage is a known value. Catches typos and prevents
  -- silently storing arbitrary text in the column.
  IF p_new_stage NOT IN (
    'nou', 'contactat', 'interesat', 'oferta_trimisa', 'negociere',
    'castigat', 'pierdut'
  ) THEN
    RAISE EXCEPTION 'Etapă invalidă: %', p_new_stage
      USING ERRCODE = 'check_violation';
  END IF;

  -- Block moving AWAY from 'castigat' if a linked sale or signed contract
  -- exists. Mirrors the client-side guard in usePipelineMutations
  -- updateStageMutation.
  IF p_old_stage = 'castigat' AND p_new_stage <> 'castigat' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.sales
       WHERE pipeline_deal_id = p_deal_id
         AND deleted_at IS NULL
    ) INTO v_has_sale;

    IF v_has_sale THEN
      RAISE EXCEPTION
        'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF p_customer_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.contracts
         WHERE customer_id = p_customer_id
           AND dealership_id = p_dealership_id
           AND status = 'signed'
           AND (p_car_id IS NULL OR car_id = p_car_id)
      ) INTO v_has_contract;

      IF v_has_contract THEN
        RAISE EXCEPTION
          'Această oportunitate are un contract semnat. Anulați contractul înainte de a schimba etapa.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._pipeline_stage_transition_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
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

DROP TRIGGER IF EXISTS pipeline_stage_transition_check ON public.sales_pipeline;

CREATE TRIGGER pipeline_stage_transition_check
  BEFORE UPDATE OF stage ON public.sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION public._pipeline_stage_transition_trigger();

COMMENT ON TRIGGER pipeline_stage_transition_check ON public.sales_pipeline IS
  'INV-55: validates stage transitions + enforces won-deal sale/contract guard on every UPDATE, including direct REST writes that bypass the client-side useUpdateStage mutation.';
