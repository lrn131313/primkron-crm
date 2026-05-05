-- =====================================================================
-- D-U6 Slice 4e — Two corrections to `_validate_pipeline_stage_transition`,
-- both surfaced during cancel-impact-preview browser testing:
--
-- (a) `pierdut` sales should NOT block a deal from leaving `castigat`.
--     Background: when the agent picks "Marchează vânzarea ca pierdut"
--     + "Mută oportunitatea la negociere", the existence check
--       `EXISTS (SELECT 1 FROM sales WHERE pipeline_deal_id = ... AND
--                deleted_at IS NULL)`
--     was true because the now-`pierdut` row stayed there. A `pierdut`
--     sale is a dead-end record — the loss is already accepted, so the
--     deal should be reopenable (retry with different car / payment).
--
-- (b) The signed-contract block must only count SALES contracts
--     (`cvcs`, `cvc_cadru`). The previous filter was untyped, so a
--     signed `test_drive` contract for the same car blocked the
--     pipeline move. A test drive is unrelated to whether the deal
--     was actually sold — only signed sales contracts are blockers.
--
-- Together these let the cancel cascade flow ("pierdut" sale +
-- pipeline → negociere) succeed without losing the strict guards on
-- truly active sales / signed sales contracts.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public._validate_pipeline_stage_transition(
  p_deal_id UUID,
  p_dealership_id UUID,
  p_old_stage TEXT,
  p_new_stage TEXT,
  p_customer_id UUID,
  p_car_id UUID
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_sale BOOLEAN;
  v_has_contract BOOLEAN;
BEGIN
  IF p_new_stage NOT IN (
    'nou', 'contactat', 'interesat', 'oferta_trimisa', 'negociere',
    'castigat', 'pierdut'
  ) THEN
    RAISE EXCEPTION 'Etapă invalidă: %', p_new_stage
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_old_stage = 'castigat' AND p_new_stage <> 'castigat' THEN
    -- PIPE-S6: scope by dealership_id (INV-54).
    -- Slice 4e: ignore `pierdut` sales — they are dead-end rows and
    -- shouldn't block the deal from being reopened. Active statuses
    -- (`castigat`, `pregatire_livrare`, `livrat`, etc.) still block.
    SELECT EXISTS (
      SELECT 1 FROM public.sales
       WHERE pipeline_deal_id = p_deal_id
         AND dealership_id = p_dealership_id
         AND deleted_at IS NULL
         AND status <> 'pierdut'
    ) INTO v_has_sale;

    IF v_has_sale THEN
      RAISE EXCEPTION
        'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF p_customer_id IS NOT NULL THEN
      -- Slice 4e: filter by document_type — a signed test_drive doesn't
      -- imply the car was sold, so it shouldn't block the pipeline move.
      SELECT EXISTS (
        SELECT 1 FROM public.contracts
         WHERE customer_id = p_customer_id
           AND dealership_id = p_dealership_id
           AND status = 'signed'
           AND document_type IN ('cvcs', 'cvc_cadru')
           AND deleted_at IS NULL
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

COMMIT;
