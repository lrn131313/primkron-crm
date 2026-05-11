-- Fix — restore original `cancel_signed_contract` body and add the
-- `_sales_allow_status_bypass` call before the sale UPDATE.
--
-- My previous patch in 20260512160000 rewrote the function with wrong
-- column names (`cancellation_reason`, `cancelled_at`, `cancelled_by`) that
-- don't exist on the `contracts` table. The original schema uses a `notes`
-- field with a textual `[Anulat YYYY-MM-DD]: reason` stamp.
--
-- This migration restores the original logic verbatim + adds the bypass
-- call so the BEFORE UPDATE blocking trigger on sales.status accepts the
-- pierdut cascade in this flow.

BEGIN;

CREATE OR REPLACE FUNCTION public.cancel_signed_contract(
  p_contract_id UUID,
  p_target_status TEXT,
  p_reason TEXT,
  p_choices JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract RECORD;
  v_dealership_id UUID;
  v_revert_car BOOLEAN;
  v_revert_pipeline BOOLEAN;
  v_sale_action TEXT;
  v_revert_customer BOOLEAN;
  v_warnings TEXT[] := ARRAY[]::TEXT[];
  v_pipeline_deal_id UUID;
  v_sale_id UUID;
  v_sale_has_payments BOOLEAN;
  v_sale_has_etransport BOOLEAN;
  v_other_signed_count INTEGER := 0;
  v_customer_lead_status TEXT;
  v_stamp TEXT;
  v_new_notes TEXT;
BEGIN
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  IF p_target_status NOT IN ('cancelled', 'reziliat') THEN
    RAISE EXCEPTION 'Status invalid: %', p_target_status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Motivul este obligatoriu';
  END IF;

  SELECT * INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contractul nu a fost găsit';
  END IF;

  IF v_contract.status <> 'signed' THEN
    RAISE EXCEPTION 'Contractul nu este în statusul "semnat"';
  END IF;

  v_revert_car      := COALESCE((p_choices->>'revert_car')::boolean, false);
  v_revert_pipeline := COALESCE((p_choices->>'revert_pipeline')::boolean, false);
  v_sale_action     := NULLIF(p_choices->>'sale_action', '');
  v_revert_customer := COALESCE((p_choices->>'revert_customer')::boolean, false);

  IF v_sale_action IS NOT NULL AND v_sale_action NOT IN ('pierdut','delete','keep') THEN
    RAISE EXCEPTION 'sale_action invalid: %', v_sale_action;
  END IF;

  -- Step 1: contract — append a dated reason stamp to `notes` and flip status
  v_stamp := format('[%s %s]: %s',
    CASE WHEN p_target_status = 'cancelled' THEN 'Anulat' ELSE 'Reziliat' END,
    CURRENT_DATE::text,
    trim(p_reason)
  );
  v_new_notes := CASE
    WHEN v_contract.notes IS NULL OR length(trim(v_contract.notes)) = 0 THEN v_stamp
    ELSE v_contract.notes || E'\n\n' || v_stamp
  END;

  UPDATE public.contracts
     SET status = p_target_status,
         signed_date = NULL,
         notes = v_new_notes
   WHERE id = v_contract.id
     AND dealership_id = v_dealership_id;

  -- Step 2: pipeline/sale dependency
  IF v_revert_pipeline AND v_contract.car_id IS NOT NULL AND v_contract.customer_id IS NOT NULL THEN
    SELECT id INTO v_pipeline_deal_id
      FROM public.sales_pipeline
     WHERE car_id = v_contract.car_id
       AND customer_id = v_contract.customer_id
       AND dealership_id = v_dealership_id
       AND stage = 'castigat'
     ORDER BY updated_at DESC NULLS LAST
     LIMIT 1;

    IF v_pipeline_deal_id IS NOT NULL THEN
      SELECT s.id,
             EXISTS(SELECT 1 FROM public.sale_payments p WHERE p.sale_id = s.id),
             COALESCE(s.etransport_status, 'not_required') NOT IN ('not_required','draft')
        INTO v_sale_id, v_sale_has_payments, v_sale_has_etransport
        FROM public.sales s
       WHERE s.pipeline_deal_id = v_pipeline_deal_id
         AND s.dealership_id = v_dealership_id
         AND s.deleted_at IS NULL;

      IF v_sale_id IS NOT NULL THEN
        IF v_sale_action = 'pierdut' THEN
          -- Bypass the BEFORE UPDATE blocking trigger on sales.status —
          -- this is a trusted cascade from a contract cancellation, not a
          -- direct user UPDATE.
          PERFORM public._sales_allow_status_bypass();

          UPDATE public.sales
             SET status = 'pierdut',
                 lost_reason = COALESCE(lost_reason, p_reason)
           WHERE id = v_sale_id
             AND dealership_id = v_dealership_id;

        ELSIF v_sale_action = 'delete' THEN
          IF v_sale_has_payments OR v_sale_has_etransport THEN
            RAISE EXCEPTION 'Vânzarea are plăți sau e-transport — nu poate fi ștearsă';
          END IF;
          PERFORM public.delete_sale_cascade(v_sale_id);

        ELSIF v_sale_action = 'keep' THEN
          v_warnings := array_append(v_warnings,
            'Vânzarea a fost păstrată — oportunitatea rămâne pe stadiul "câștigat" și trebuie tratată manual.');
          v_revert_pipeline := false;

        ELSE
          RAISE EXCEPTION 'Există o vânzare pe această oportunitate — alegeți ce se întâmplă cu ea';
        END IF;
      END IF;

      IF v_revert_pipeline THEN
        UPDATE public.sales_pipeline
           SET stage = 'negociere',
               probability_percentage = 50,
               stage_changed_at = NOW(),
               closed_date = NULL
         WHERE id = v_pipeline_deal_id
           AND dealership_id = v_dealership_id;
      END IF;
    ELSE
      v_warnings := array_append(v_warnings,
        'Nu a fost găsită nicio oportunitate câștigată asociată — nimic de revertit pe pipeline.');
    END IF;
  END IF;

  -- Step 3: car revert
  IF v_revert_car AND v_contract.car_id IS NOT NULL THEN
    UPDATE public.cars
       SET status = 'available',
           sold_at = NULL,
           sold_to = NULL
     WHERE id = v_contract.car_id
       AND dealership_id = v_dealership_id;
  END IF;

  -- Step 4: customer revert
  IF v_revert_customer AND v_contract.customer_id IS NOT NULL THEN
    SELECT COUNT(*)
      INTO v_other_signed_count
      FROM public.contracts
     WHERE customer_id = v_contract.customer_id
       AND dealership_id = v_dealership_id
       AND id <> v_contract.id
       AND status = 'signed'
       AND document_type IN ('cvcs', 'cvc_cadru')
       AND deleted_at IS NULL;

    IF v_other_signed_count = 0 THEN
      SELECT lead_status INTO v_customer_lead_status
        FROM public.customers
       WHERE id = v_contract.customer_id
         AND dealership_id = v_dealership_id;

      IF v_customer_lead_status = 'client' THEN
        UPDATE public.customers
           SET lead_status = 'activ'
         WHERE id = v_contract.customer_id
           AND dealership_id = v_dealership_id;
      END IF;
    ELSE
      v_warnings := array_append(v_warnings,
        format('Clientul are %s alte contracte semnate — statusul de "client" nu a fost schimbat.', v_other_signed_count));
    END IF;
  END IF;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id,
    auth.uid(),
    CASE WHEN p_target_status = 'cancelled' THEN 'contract_cancelled' ELSE 'contract_reziliat' END,
    'contracts',
    v_contract.id,
    v_contract.customer_id,
    v_contract.car_id,
    CASE WHEN p_target_status = 'cancelled'
         THEN format('Contract anulat: %s', v_contract.contract_number)
         ELSE format('Contract reziliat: %s', v_contract.contract_number)
    END,
    jsonb_build_object(
      'reason', p_reason,
      'choices', p_choices,
      'warnings', to_jsonb(v_warnings)
    )
  );

  RETURN jsonb_build_object(
    'contract_id', v_contract.id,
    'new_status', p_target_status,
    'warnings', to_jsonb(v_warnings)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_signed_contract(UUID, TEXT, TEXT, JSONB) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.cancel_signed_contract(UUID, TEXT, TEXT, JSONB) FROM PUBLIC, anon;

NOTIFY pgrst, 'reload schema';

COMMIT;
