-- ============================================================
-- ANAF soft-gate on livrat → pregatire_livrare transition.
--
-- Background:
--   When a sale was delivered (`livrat`) and an invoice has already been
--   sent to ANAF SPV (anaf_status IN ('sent','accepted')), reverting the
--   status to `pregatire_livrare` desynchronizes the CRM record from
--   ANAF — the invoice still exists on the SPV side and the buyer holds
--   it. The correct fiscal flow is to issue a storno FIRST, then walk
--   the sale back.
--
-- Decision (user 2026-05-14): NOT a hard block. User can still proceed
-- with a conscious override, captured in the ledger metadata so an
-- auditor can later see "yes, we knew, and we did it anyway."
--
-- Pattern: add a soft-gate flag to `change_sale_status` that the client
-- must pass `true` to bypass the warning. Server raises a specific
-- ERRCODE/HINT that the client recognises and renders a warning dialog.
-- ============================================================

DROP FUNCTION IF EXISTS public.change_sale_status(uuid, text, text, text, integer);

CREATE OR REPLACE FUNCTION public.change_sale_status(
  p_sale_id uuid,
  p_target_status text,
  p_reason text DEFAULT NULL,
  p_reason_detail text DEFAULT NULL,
  p_expected_version integer DEFAULT NULL,
  p_acknowledge_anaf_mismatch boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid;
  v_role public.app_role;
  v_sale public.sales%ROWTYPE;
  v_dealership_id uuid;
  v_allowed boolean;
  v_has_signed_contract boolean;
  v_transition_id uuid;
  v_before_snapshot jsonb;
  v_after_snapshot jsonb;
  v_anaf_invoices_count int;
  v_extra_metadata jsonb := '{}'::jsonb;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Neautentificat' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sale FROM public.sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea nu a fost găsită' USING ERRCODE = 'P0002';
  END IF;

  v_dealership_id := v_sale.dealership_id;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_user_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Acces interzis: nu aparții acestui dealership'
      USING ERRCODE = '42501';
  END IF;

  IF p_expected_version IS NOT NULL
     AND v_sale.version IS NOT NULL
     AND v_sale.version <> p_expected_version THEN
    RAISE EXCEPTION 'Conflict de versiune: așteptată v%, găsită v%',
      p_expected_version, v_sale.version
      USING ERRCODE = '40001';
  END IF;

  IF v_sale.status = p_target_status THEN
    RETURN jsonb_build_object(
      'status', 'noop',
      'sale_id', p_sale_id,
      'current_status', v_sale.status
    );
  END IF;

  v_role := public.get_user_role(v_user_id);

  v_has_signed_contract := EXISTS (
    SELECT 1 FROM public.contracts
    WHERE car_id = v_sale.car_id
      AND dealership_id = v_dealership_id
      AND status = 'signed'
      AND document_type IN ('cvcs', 'cvc_cadru')
  );

  v_allowed := public._validate_sale_status_transition(
    v_sale.status, p_target_status, v_role, v_has_signed_contract, p_reason
  );

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Tranziție invalidă: % → % (rol: %, contract semnat: %)',
      v_sale.status, p_target_status, v_role, v_has_signed_contract
      USING ERRCODE = 'P0001',
            HINT = 'Verifică matricea FSM sau cere unui owner/admin să facă schimbarea';
  END IF;

  -- ── ANAF soft-gate (livrat → pregatire_livrare with sent/accepted invoice) ──
  IF v_sale.status = 'livrat' AND p_target_status = 'pregatire_livrare' THEN
    SELECT COUNT(*) INTO v_anaf_invoices_count
    FROM public.invoices
    WHERE sale_id = p_sale_id
      AND deleted_at IS NULL
      AND anaf_status IN ('sent', 'accepted');

    IF v_anaf_invoices_count > 0 AND NOT p_acknowledge_anaf_mismatch THEN
      RAISE EXCEPTION
        'Vânzarea are % facturi trimise la ANAF. Emite mai întâi Storno pentru a păstra coerența fiscală — sau confirmă continuarea cu acknowledge_anaf_mismatch=true.',
        v_anaf_invoices_count
        USING ERRCODE = 'P0002',
              HINT = 'ANAF_INVOICE_ACTIVE';
    END IF;

    IF v_anaf_invoices_count > 0 AND p_acknowledge_anaf_mismatch THEN
      v_extra_metadata := jsonb_build_object(
        'anaf_invoices_count', v_anaf_invoices_count,
        'anaf_mismatch_acknowledged', true
      );
    END IF;
  END IF;

  v_before_snapshot := to_jsonb(v_sale);

  PERFORM set_config('app.sale_status_rpc', 'true', true);

  UPDATE public.sales
  SET status = p_target_status,
      cancelled_at = CASE
        WHEN p_target_status = 'pierdut' THEN now()
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE cancelled_at
      END,
      lost_reason = CASE
        WHEN p_target_status = 'pierdut' THEN p_reason
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE lost_reason
      END,
      lost_reason_detail = CASE
        WHEN p_target_status = 'pierdut' THEN p_reason_detail
        WHEN v_sale.status = 'pierdut' AND p_target_status <> 'pierdut' THEN NULL
        ELSE lost_reason_detail
      END,
      is_financially_secured = CASE
        WHEN p_target_status = 'livrat' AND p_reason = 'unsecured_override' THEN true
        ELSE is_financially_secured
      END,
      actual_delivery_date = CASE
        WHEN p_target_status = 'livrat' AND actual_delivery_date IS NULL THEN now()::date
        WHEN v_sale.status = 'livrat' AND p_target_status <> 'livrat' THEN NULL
        ELSE actual_delivery_date
      END
  WHERE id = p_sale_id;

  SELECT to_jsonb(s) INTO v_after_snapshot
  FROM public.sales s WHERE s.id = p_sale_id;

  -- Stitch the override metadata into the after_snapshot so it's auditable.
  IF v_extra_metadata <> '{}'::jsonb THEN
    v_after_snapshot := v_after_snapshot || jsonb_build_object('_override', v_extra_metadata);
  END IF;

  INSERT INTO public.sale_status_transitions (
    sale_id, dealership_id, from_status, to_status,
    actor_user_id, actor_role, reason, reason_detail,
    before_snapshot, after_snapshot
  ) VALUES (
    p_sale_id, v_dealership_id, v_sale.status, p_target_status,
    v_user_id, v_role,
    NULLIF(trim(coalesce(p_reason, '')), ''),
    NULLIF(trim(coalesce(p_reason_detail, '')), ''),
    v_before_snapshot, v_after_snapshot
  ) RETURNING id INTO v_transition_id;

  RETURN jsonb_build_object(
    'status', 'success',
    'sale_id', p_sale_id,
    'from_status', v_sale.status,
    'to_status', p_target_status,
    'transition_id', v_transition_id,
    'has_signed_contract', v_has_signed_contract,
    'anaf_mismatch_acknowledged',
      CASE WHEN v_extra_metadata <> '{}'::jsonb THEN true ELSE false END
  );
END;
$$;

COMMENT ON FUNCTION public.change_sale_status IS
  'Single server-side entry point for sales.status changes. Locks the sale row, validates the FSM transition, applies the status change + side-effect columns, and writes a row to sale_status_transitions ledger. Soft-gate: livrat → pregatire_livrare with sent/accepted ANAF invoices requires p_acknowledge_anaf_mismatch=true (raises HINT=ANAF_INVOICE_ACTIVE otherwise — client surfaces a warning dialog).';

REVOKE ALL ON FUNCTION public.change_sale_status(uuid, text, text, text, integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.change_sale_status(uuid, text, text, text, integer, boolean) TO authenticated;
