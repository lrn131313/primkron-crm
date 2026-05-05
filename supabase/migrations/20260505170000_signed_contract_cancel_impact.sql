-- =====================================================================
-- D-U6 Slice 4e — Signed-contract cancellation with impact preview +
-- granular opt-in cascade.
--
-- Replaces the silent auto-cascade that fired on `signed → cancelled` /
-- `signed → reziliat` (the previous flow simply called
-- `revert_sold_car_cascade` server-side and rolled back the contract
-- status when ANY part of the cascade failed — which left state
-- inconsistent and gave the agent zero visibility).
--
-- New flow:
--   1. UI calls `get_signed_contract_revert_impact(p_contract_id)` to
--      build a preview of what cancellation WOULD touch.
--   2. Agent picks per-side-effect what should happen, supplies a
--      mandatory motivation, picks Anulare vs Reziliere.
--   3. UI calls `cancel_signed_contract(p_contract_id, p_target_status,
--      p_reason, p_choices)`. Server is the only place where the
--      cascade actually executes — atomic, dealership-gated, with
--      explicit user intent encoded in `p_choices`.
--
-- Mirrors the project-wide "delete impact preview" convention
-- (`feedback_delete_impact_preview_convention.md`) — same UX shape, but
-- for state transitions instead of hard deletes.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1) Preview RPC — pure read, returns what would change.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_signed_contract_revert_impact(
  p_contract_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract RECORD;
  v_dealership_id UUID;
  v_car_payload JSONB := NULL;
  v_pipeline_payload JSONB := NULL;
  v_sale_payload JSONB := NULL;
  v_customer_payload JSONB := NULL;
  v_pipeline_deal_id UUID;
  v_pipeline_stage TEXT;
  v_sale_id UUID;
  v_sale_status TEXT;
  v_sale_has_payments BOOLEAN := false;
  v_sale_has_etransport BOOLEAN := false;
  v_other_signed_count INTEGER := 0;
  v_customer_lead_status TEXT;
  v_customer_label TEXT;
BEGIN
  -- Auth gate (INV-54)
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  -- Pull contract + assert tenant
  SELECT * INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contractul nu a fost găsit';
  END IF;

  IF v_contract.status <> 'signed' THEN
    RAISE EXCEPTION 'Contractul nu este în statusul "semnat"';
  END IF;

  -- ── Car ────────────────────────────────────────────────────────────
  IF v_contract.car_id IS NOT NULL THEN
    SELECT jsonb_build_object(
             'id', cars.id,
             'label', cars.make || ' ' || cars.model || ' (' || cars.year || ')',
             'current_status', cars.status,
             'proposed_status', 'available'
           )
      INTO v_car_payload
      FROM public.cars
     WHERE cars.id = v_contract.car_id
       AND cars.dealership_id = v_dealership_id;
  END IF;

  -- ── Pipeline deal (most recent matching by car+customer) ──────────
  IF v_contract.car_id IS NOT NULL AND v_contract.customer_id IS NOT NULL THEN
    SELECT id, stage
      INTO v_pipeline_deal_id, v_pipeline_stage
      FROM public.sales_pipeline
     WHERE car_id = v_contract.car_id
       AND customer_id = v_contract.customer_id
       AND dealership_id = v_dealership_id
     ORDER BY updated_at DESC NULLS LAST
     LIMIT 1;

    IF v_pipeline_deal_id IS NOT NULL AND v_pipeline_stage = 'castigat' THEN
      v_pipeline_payload := jsonb_build_object(
        'id', v_pipeline_deal_id,
        'current_stage', v_pipeline_stage,
        'proposed_stage', 'negociere'
      );

      -- Sale auto-created by fn_pipeline_won_to_sale (or manual)
      SELECT s.id, s.status,
             EXISTS(SELECT 1 FROM public.sale_payments p WHERE p.sale_id = s.id),
             COALESCE(s.etransport_status, 'not_required') NOT IN ('not_required', 'draft')
        INTO v_sale_id, v_sale_status, v_sale_has_payments, v_sale_has_etransport
        FROM public.sales s
       WHERE s.pipeline_deal_id = v_pipeline_deal_id
         AND s.dealership_id = v_dealership_id
         AND s.deleted_at IS NULL;

      IF v_sale_id IS NOT NULL THEN
        v_sale_payload := jsonb_build_object(
          'id', v_sale_id,
          'current_status', v_sale_status,
          'has_payments', v_sale_has_payments,
          'has_etransport', v_sale_has_etransport,
          'options', CASE
            WHEN v_sale_has_payments OR v_sale_has_etransport
              -- Real activity already happened on the sale; "delete" is
              -- destructive enough that we don't surface it as an option
              -- here. Agent has to mark `pierdut` with reason.
              THEN jsonb_build_array('pierdut', 'keep')
            ELSE jsonb_build_array('pierdut', 'delete', 'keep')
          END
        );
      END IF;
    END IF;
  END IF;

  -- ── Customer ───────────────────────────────────────────────────────
  IF v_contract.customer_id IS NOT NULL THEN
    SELECT lead_status,
           CASE customer_type
             WHEN 'business' THEN COALESCE(company_name, '—')
             ELSE TRIM(COALESCE(first_name,'') || ' ' || COALESCE(last_name,''))
           END
      INTO v_customer_lead_status, v_customer_label
      FROM public.customers
     WHERE id = v_contract.customer_id
       AND dealership_id = v_dealership_id;

    -- Other signed sales contracts for the same customer (NOT this one)
    SELECT COUNT(*)
      INTO v_other_signed_count
      FROM public.contracts
     WHERE customer_id = v_contract.customer_id
       AND dealership_id = v_dealership_id
       AND id <> v_contract.id
       AND status = 'signed'
       AND document_type IN ('cvcs', 'cvc_cadru')
       AND deleted_at IS NULL;

    v_customer_payload := jsonb_build_object(
      'id', v_contract.customer_id,
      'label', v_customer_label,
      'current_lead_status', v_customer_lead_status,
      'proposed_lead_status', CASE
        WHEN v_other_signed_count > 0 THEN v_customer_lead_status
        WHEN v_customer_lead_status = 'client' THEN 'activ'
        ELSE v_customer_lead_status
      END,
      'blocked_by_other_signed', v_other_signed_count > 0,
      'other_signed_count', v_other_signed_count
    );
  END IF;

  RETURN jsonb_build_object(
    'contract', jsonb_build_object(
      'id', v_contract.id,
      'number', v_contract.contract_number,
      'document_type', v_contract.document_type
    ),
    'car', v_car_payload,
    'pipeline_deal', v_pipeline_payload,
    'auto_sale', v_sale_payload,
    'customer', v_customer_payload
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_signed_contract_revert_impact(UUID) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_signed_contract_revert_impact(UUID) FROM PUBLIC, anon;


-- ---------------------------------------------------------------------
-- 2) Execute RPC — atomic, idempotent-friendly, choice-driven.
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cancel_signed_contract(
  p_contract_id UUID,
  p_target_status TEXT,    -- 'cancelled' or 'reziliat'
  p_reason TEXT,
  p_choices JSONB          -- { revert_car: bool, revert_pipeline: bool, sale_action: 'pierdut'|'delete'|'keep'|null, revert_customer: bool }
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
  -- Auth gate
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  -- Validate input
  IF p_target_status NOT IN ('cancelled', 'reziliat') THEN
    RAISE EXCEPTION 'Status invalid: %', p_target_status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Motivul este obligatoriu';
  END IF;

  -- Pull contract under lock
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

  -- Extract choices with defaults (defaults = revert nothing — explicit opt-in)
  v_revert_car      := COALESCE((p_choices->>'revert_car')::boolean, false);
  v_revert_pipeline := COALESCE((p_choices->>'revert_pipeline')::boolean, false);
  v_sale_action     := NULLIF(p_choices->>'sale_action', '');
  v_revert_customer := COALESCE((p_choices->>'revert_customer')::boolean, false);

  IF v_sale_action IS NOT NULL AND v_sale_action NOT IN ('pierdut','delete','keep') THEN
    RAISE EXCEPTION 'sale_action invalid: %', v_sale_action;
  END IF;

  -- ── Step 1: Update the contract itself (status + notes + clear signed_date) ─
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

  -- ── Step 2: Resolve the pipeline → sale dependency before pipeline move ─
  -- We have to handle the sale FIRST because the
  -- _validate_pipeline_stage_transition trigger blocks moving a deal out
  -- of `castigat` if a sale row still references it.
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
          UPDATE public.sales
             SET status = 'pierdut',
                 lost_reason = COALESCE(lost_reason, p_reason)
           WHERE id = v_sale_id
             AND dealership_id = v_dealership_id;

        ELSIF v_sale_action = 'delete' THEN
          IF v_sale_has_payments OR v_sale_has_etransport THEN
            -- Defensive: the preview RPC strips 'delete' from options when
            -- this is true, but a stale UI could still POST it.
            RAISE EXCEPTION 'Vânzarea are plăți sau e-transport — nu poate fi ștearsă';
          END IF;
          PERFORM public.delete_sale_cascade(v_sale_id);

        ELSIF v_sale_action = 'keep' THEN
          v_warnings := array_append(v_warnings,
            'Vânzarea a fost păstrată — oportunitatea rămâne pe stadiul "câștigat" și trebuie tratată manual.');
          v_revert_pipeline := false;

        ELSE
          -- No sale_action chosen but pipeline revert was asked AND sale
          -- exists → block, can't move pipeline silently.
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

  -- ── Step 3: Car revert ─────────────────────────────────────────────
  IF v_revert_car AND v_contract.car_id IS NOT NULL THEN
    UPDATE public.cars
       SET status = 'available',
           sold_at = NULL,
           sold_to = NULL
     WHERE id = v_contract.car_id
       AND dealership_id = v_dealership_id;
  END IF;

  -- ── Step 4: Customer revert ────────────────────────────────────────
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

  -- ── Step 5: Activity log (single row, full payload) ────────────────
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
