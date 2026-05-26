-- Plan tier gating — RPC guards (Slice 6, defense-in-depth Layer 2).
--
-- SECURITY DEFINER RPCs bypass RLS. The Slice 5 predicate appended to
-- every policy on a gated table only fires when the calling role goes
-- through the policy — SECURITY DEFINER functions running as the
-- function owner do not. This migration adds an explicit feature check
-- at the top of every mutating RPC touching a gated table.
--
-- When the guard trips, the function raises:
--   ERRCODE 42501 (insufficient_privilege)
--   MESSAGE 'feature_not_in_plan'
--   HINT    'module.<key>'
--
-- The frontend's translateDbError() reads the HINT to surface a
-- Romanian toast with an [Upgradează] CTA pointing at
-- /planuri?highlight=module.<key>.
--
-- Skipped (deliberate):
--   * update_reservation_customer  — touches only car_reservations + cars
--                                    (both universal).
--   * revert_sold_car_cascade      — universal-module helper; called from
--                                    already-gated parents AND must remain
--                                    callable for post-downgrade cleanup
--                                    of orphan signed contracts.
--   * delete_car_cascade,
--     delete_customer_cascade,
--     set_car_*, generate_*_number — universal or pure trigger helpers.
--
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 6)

-- ── cancel_signed_contract ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.cancel_signed_contract(p_contract_id uuid, p_target_status text, p_reason text, p_choices jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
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
$function$;

-- ── change_sale_status ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.change_sale_status(p_sale_id uuid, p_target_status text, p_reason text DEFAULT NULL::text, p_reason_detail text DEFAULT NULL::text, p_expected_version integer DEFAULT NULL::integer, p_acknowledge_anaf_mismatch boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.sales')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.sales';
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
$function$;

-- ── change_service_status ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.change_service_status(p_id uuid, p_status text)
 RETURNS service_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller_dealership uuid;
  v_old_status text;
  v_order_dealership uuid;
  v_car_id uuid;
  v_order public.service_orders;
BEGIN
  IF p_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'id and status are required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, status, car_id
    INTO v_order_dealership, v_old_status, v_car_id
  FROM public.service_orders WHERE id = p_id FOR UPDATE;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  IF NOT public._validate_service_status_transition(v_old_status, p_status) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', v_old_status, p_status
      USING ERRCODE = 'P0001', HINT = 'INVALID_STATUS_TRANSITION';
  END IF;

  -- Bypass the direct-write guard for this UPDATE.
  PERFORM set_config('app.service_status_bypass', 'on', true);

  UPDATE public.service_orders
  SET
    status = p_status,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE NULL END
  WHERE id = p_id
  RETURNING * INTO v_order;

  PERFORM set_config('app.service_status_bypass', '', true);

  RETURN v_order;
END;
$function$;

-- ── clone_contract_to_draft ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.clone_contract_to_draft(p_contract_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_source record;
  v_new_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
  END IF;


  SELECT *
    INTO v_source
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul sursă nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  -- contract_number is filled atomically by the
  -- generate_contract_number BEFORE INSERT trigger; we pass an empty
  -- placeholder. Chips are unfrozen so the new draft re-resolves
  -- against current source rows on first render.
  INSERT INTO public.contracts (
    dealership_id,
    created_by,
    contract_number,
    document_type,
    customer_id,
    car_id,
    sale_price,
    down_payment,
    payment_method,
    notes,
    customer_feedback,
    test_drive_date,
    test_drive_route,
    test_drive_duration,
    test_drive_km_start,
    test_drive_km_end,
    test_drive_interested,
    assigned_agent_id,
    contract_data,
    status,
    body_json,
    body_html
  ) VALUES (
    v_source.dealership_id,
    v_user_id,
    '',
    v_source.document_type,
    v_source.customer_id,
    v_source.car_id,
    v_source.sale_price,
    v_source.down_payment,
    v_source.payment_method,
    v_source.notes,
    v_source.customer_feedback,
    v_source.test_drive_date,
    v_source.test_drive_route,
    v_source.test_drive_duration,
    v_source.test_drive_km_start,
    v_source.test_drive_km_end,
    v_source.test_drive_interested,
    v_source.assigned_agent_id,
    v_source.contract_data,
    'draft',
    public.unfreeze_contract_chips(v_source.body_json),
    v_source.body_html
  ) RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'new_contract_id', v_new_id,
    'source_contract_id', p_contract_id,
    'status', 'draft'
  );
END;
$function$;

-- ── complete_assigned_task ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.complete_assigned_task(p_task_id uuid, p_status text DEFAULT 'completed'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id     UUID := auth.uid();
  v_dealership_id UUID;
BEGIN
  -- Validate status value
  IF p_status NOT IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: must be completed or cancelled';
  END IF;

  -- Fetch task metadata
  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = p_task_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.tasks')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.tasks';
  END IF;


  -- Dealership must be active
  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  -- Caller must be in task_assignees
  IF NOT EXISTS (
    SELECT 1 FROM public.task_assignees
    WHERE task_id = p_task_id AND user_id = v_caller_id
  ) AND NOT is_saas_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Access denied: you are not assigned to this task';
  END IF;

  -- Update task status and completed_at (set only when completing, not cancelling)
  UPDATE public.tasks
  SET
    status       = p_status,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE completed_at END
  WHERE id = p_task_id;
END;
$function$;

-- ── create_or_replace_test_drive ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_or_replace_test_drive(p_customer_id uuid, p_car_id uuid, p_assigned_agent_id uuid DEFAULT NULL::uuid, p_test_drive_date timestamp with time zone DEFAULT NULL::timestamp with time zone, p_test_drive_route text DEFAULT NULL::text, p_test_drive_duration integer DEFAULT NULL::integer, p_test_drive_km_start integer DEFAULT NULL::integer, p_notes text DEFAULT NULL::text, p_force_replace boolean DEFAULT false, p_customer_feedback text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller_id UUID := auth.uid();
  v_dealership_id UUID;
  v_existing RECORD;
  v_new_id UUID;
  v_car_status TEXT;
  v_violated_constraint TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_caller_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.test_drive')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.test_drive';
  END IF;


  IF p_car_id IS NULL THEN
    RAISE EXCEPTION 'TD_CAR_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id
      AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF p_assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = p_assigned_agent_id
      AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  SELECT status INTO v_car_status
  FROM cars
  WHERE id = p_car_id AND dealership_id = v_dealership_id
  FOR UPDATE;

  IF v_car_status IS NULL THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF v_car_status = 'sold' THEN
    RAISE EXCEPTION 'TD_CAR_SOLD';
  END IF;

  SELECT td.id, td.customer_id, td.status
  INTO v_existing
  FROM test_drives td
  WHERE td.dealership_id = v_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled')
  ORDER BY td.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_existing.id IS NOT NULL THEN
    IF NOT p_force_replace THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
    END IF;

    UPDATE test_drives
    SET status = 'cancelled',
        updated_at = NOW()
    WHERE id = v_existing.id;

    -- Auto-cancel marker now lives in test_drive_notes (was: appended
    -- to test_drives.notes column, which has been dropped).
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_existing.id, v_dealership_id, '[Anulat automat — înlocuit cu test drive nou]', 'note', v_caller_id);

    INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
    SELECT
      v_dealership_id,
      v_caller_id,
      COALESCE(p.full_name, 'Utilizator'),
      'test_drive_cancelled',
      'test_drive',
      v_existing.id,
      p_car_id,
      v_existing.customer_id,
      'Test drive actualizat: Anulat (înlocuit automat)'
    FROM profiles p WHERE p.id = v_caller_id;
  END IF;

  BEGIN
    INSERT INTO test_drives (
      dealership_id, customer_id, car_id, assigned_agent_id,
      test_drive_date, test_drive_route, test_drive_duration,
      test_drive_km_start, status, created_by
    ) VALUES (
      v_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS v_violated_constraint = CONSTRAINT_NAME;
      IF v_violated_constraint = 'ux_test_drives_one_active_per_car' THEN
        RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
      ELSE
        RAISE;
      END IF;
  END;

  IF p_notes IS NOT NULL AND TRIM(p_notes) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, v_dealership_id, v_caller_id, TRIM(p_notes), 'note');
  END IF;

  IF p_customer_feedback IS NOT NULL AND TRIM(p_customer_feedback) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, v_dealership_id, v_caller_id, TRIM(p_customer_feedback), 'feedback');
  END IF;

  INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
  SELECT
    v_dealership_id,
    v_caller_id,
    COALESCE(p.full_name, 'Utilizator'),
    'test_drive_created',
    'test_drive',
    v_new_id,
    p_car_id,
    p_customer_id,
    CASE WHEN v_existing.id IS NOT NULL
      THEN 'Test drive programat (înlocuiește un test drive anterior)'
      ELSE 'Test drive programat'
    END
  FROM profiles p WHERE p.id = v_caller_id;

  RETURN jsonb_build_object(
    'id', v_new_id,
    'replaced_id', v_existing.id,
    'status', 'created'
  );
END;
$function$;

-- ── create_service_order_atomic ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_service_order_atomic(p_order jsonb, p_items jsonb DEFAULT '[]'::jsonb, p_parts jsonb DEFAULT '[]'::jsonb, p_dealership_id uuid DEFAULT NULL::uuid, p_created_by uuid DEFAULT NULL::uuid)
 RETURNS service_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_creator uuid;
  v_car_id uuid;
  v_branch_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_dealership_id IS NULL THEN
    RAISE EXCEPTION 'dealership_id is required';
  END IF;

  v_creator := auth.uid();
  IF v_creator IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = v_creator;
  IF v_caller_dealership IS NULL OR v_caller_dealership <> p_dealership_id THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership'
      USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(p_dealership_id, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  v_car_id      := NULLIF(p_order->>'car_id', '')::uuid;
  v_branch_id   := NULLIF(p_order->>'branch_id', '')::uuid;
  v_mechanic_id := NULLIF(p_order->>'mechanic_id', '')::uuid;

  IF v_car_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.cars
    WHERE id = v_car_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'car_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
    END IF;
  END IF;

  IF v_branch_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.branches
    WHERE id = v_branch_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'branch_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_BRANCH_ID';
    END IF;
  END IF;

  IF v_mechanic_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.profiles
    WHERE id = v_mechanic_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
    END IF;
  END IF;

  INSERT INTO public.service_orders (
    dealership_id, created_by, branch_id,
    car_id, mechanic_id, mechanic_text,
    title,
    status, priority,
    reception_date, estimated_completion, completed_at,
    km_at_reception,
    client_request,
    warranty_until,
    currency, exchange_rate,
    order_number
  )
  VALUES (
    p_dealership_id,
    v_creator,
    v_branch_id,
    v_car_id,
    v_mechanic_id,
    p_order->>'mechanic_text',
    p_order->>'title',
    COALESCE(p_order->>'status', 'scheduled'),
    COALESCE(p_order->>'priority', 'normal'),
    COALESCE(NULLIF(p_order->>'reception_date', '')::timestamptz, now()),
    NULLIF(p_order->>'estimated_completion', '')::timestamptz,
    NULLIF(p_order->>'completed_at', '')::timestamptz,
    NULLIF(p_order->>'km_at_reception', '')::int,
    p_order->>'client_request',
    NULLIF(p_order->>'warranty_until', '')::timestamptz,
    COALESCE(p_order->>'currency', 'RON'),
    NULLIF(p_order->>'exchange_rate', '')::numeric,
    ''
  )
  RETURNING * INTO v_order;

  IF jsonb_array_length(p_items) > 0 THEN
    INSERT INTO public.service_items (
      service_order_id, description, item_type,
      quantity, unit_price, total_price, sort_order
    )
    SELECT
      v_order.id,
      elem->>'description',
      COALESCE(elem->>'item_type', 'labor'),
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
  END IF;

  IF jsonb_array_length(p_parts) > 0 THEN
    INSERT INTO public.service_parts (
      service_order_id, part_name, part_number,
      quantity, unit_price, total_price,
      supplier, sort_order
    )
    SELECT
      v_order.id,
      elem->>'part_name',
      elem->>'part_number',
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      elem->>'supplier',
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = v_order.id;
  RETURN v_order;
END;
$function$;

-- ── create_storno_invoice ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_storno_invoice(p_original_invoice_id uuid, p_issue_date date, p_storno_reason text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_original RECORD;
  v_dealership_id UUID;
  v_series_id UUID;
  v_prefix TEXT;
  v_next_number INTEGER;
  v_invoice_number TEXT;
  v_new_invoice_id UUID;
BEGIN
  -- Get caller's dealership
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User is not associated with any dealership';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;


  -- Validate: storno reason is required (fiscal compliance)
  IF trim(COALESCE(p_storno_reason, '')) = '' THEN
    RAISE EXCEPTION 'Motivul stornării este obligatoriu';
  END IF;

  -- Lock and fetch original invoice (scoped to dealership to prevent info leak)
  SELECT *
    INTO v_original
    FROM public.invoices
   WHERE id = p_original_invoice_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura nu a fost găsită';
  END IF;

  -- Validate: cannot storno a storno
  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Nu se poate storna o factură storno';
  END IF;

  -- Validate: only accepted invoices can be stornoed
  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Doar facturile acceptate de ANAF pot fi stornate';
  END IF;

  -- Validate: no existing storno for this original (partial unique index also enforces)
  IF EXISTS (
    SELECT 1 FROM public.invoices
     WHERE original_invoice_id = p_original_invoice_id
       AND invoice_type = 'storno'
  ) THEN
    RAISE EXCEPTION 'Această factură a fost deja stornată';
  END IF;

  -- Validate: issue date constraints
  IF p_issue_date < v_original.issue_date THEN
    RAISE EXCEPTION 'Data stornării nu poate fi înainte de data facturii originale';
  END IF;

  IF p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data stornării nu poate fi în viitor';
  END IF;

  -- Get next number: try original series_id if active
  IF v_original.series_id IS NOT NULL THEN
    UPDATE public.invoice_series
       SET current_number = current_number + 1,
           updated_at = now()
     WHERE id = v_original.series_id
       AND is_active = true
    RETURNING id, prefix, current_number
    INTO v_series_id, v_prefix, v_next_number;
  END IF;

  -- Fallback: dealership's first active series (with FOR UPDATE to prevent race)
  IF v_series_id IS NULL THEN
    SELECT id INTO v_series_id
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id
       AND is_active = true
     ORDER BY created_at ASC
     LIMIT 1
     FOR UPDATE;

    IF v_series_id IS NULL THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi pentru acest dealership';
    END IF;

    UPDATE public.invoice_series
       SET current_number = current_number + 1,
           updated_at = now()
     WHERE id = v_series_id
    RETURNING prefix, current_number
    INTO v_prefix, v_next_number;
  END IF;

  -- Format: PREFIX-YYYY-NNNN
  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');

  -- Insert storno invoice (due_date = NULL, not copied from original)
  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id, branch_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_iban, supplier_bank,
    supplier_phone, supplier_email,
    customer_name, customer_cui, customer_cnp, customer_address,
    customer_city, customer_county, customer_phone, customer_email,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, notes,
    created_by, anaf_status, original_invoice_id, series_id, storno_reason
  ) VALUES (
    v_original.dealership_id, v_original.sale_id, v_original.customer_id, v_original.branch_id,
    v_invoice_number, 'storno', p_issue_date, NULL, v_original.currency,
    v_original.supplier_name, v_original.supplier_cui, v_original.supplier_reg_com, v_original.supplier_address,
    v_original.supplier_city, v_original.supplier_county, v_original.supplier_iban, v_original.supplier_bank,
    v_original.supplier_phone, v_original.supplier_email,
    v_original.customer_name, v_original.customer_cui, v_original.customer_cnp, v_original.customer_address,
    v_original.customer_city, v_original.customer_county, v_original.customer_phone, v_original.customer_email,
    -v_original.total_without_vat, -v_original.vat_total, -v_original.total_with_vat,
    v_original.payment_method, v_original.payment_terms, p_notes,
    auth.uid(), 'draft', p_original_invoice_id, v_series_id, p_storno_reason
  )
  RETURNING id INTO v_new_invoice_id;

  -- Copy invoice lines with negated quantities/amounts (BT-146: unit_price stays positive)
  INSERT INTO public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code, unit_price,
    discount_amount, line_total, vat_rate, vat_amount, vin
  )
  SELECT
    v_new_invoice_id, line_no, description, -quantity, unit_code, unit_price,
    -COALESCE(discount_amount, 0), -line_total, vat_rate, -vat_amount, vin
  FROM public.invoice_lines
  WHERE invoice_id = p_original_invoice_id
  ORDER BY line_no;

  RETURN v_new_invoice_id;
END;
$function$;

-- ── create_task_with_assignees ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.create_task_with_assignees(task_payload jsonb, assignee_ids uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_new_task_id  UUID;
  v_dealership_id UUID;
  v_caller_id    UUID := auth.uid();
  v_assignee_id  UUID;
BEGIN
  -- Validate: at least one assignee required
  IF assignee_ids IS NULL OR array_length(assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Resolve dealership_id from payload or caller profile
  v_dealership_id := (task_payload->>'dealership_id')::UUID;
  IF v_dealership_id IS NULL THEN
    SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = v_caller_id;
  END IF;

  -- Caller must belong to this dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Access denied: caller does not belong to dealership';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.tasks')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.tasks';
  END IF;


  -- Dealership must be active
  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  -- All assignees must belong to the same dealership
  IF EXISTS (
    SELECT 1 FROM unnest(assignee_ids) AS aid
    WHERE NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = aid AND p.dealership_id = v_dealership_id
    )
  ) THEN
    RAISE EXCEPTION 'All assignees must belong to the same dealership';
  END IF;

  -- Insert the task; assigned_to = first assignee for legacy compat
  INSERT INTO public.tasks (
    dealership_id,
    title,
    description,
    task_type,
    priority,
    status,
    due_date,
    related_customer_id,
    related_car_id,
    related_sale_id,
    created_by,
    assigned_to,
    recurrence_type,
    recurrence_interval,
    recurrence_end_date
  ) VALUES (
    v_dealership_id,
    task_payload->>'title',
    task_payload->>'description',
    task_payload->>'task_type',
    COALESCE(task_payload->>'priority', 'medium'),
    COALESCE(task_payload->>'status', 'pending'),
    (task_payload->>'due_date')::TIMESTAMPTZ,
    (task_payload->>'related_customer_id')::UUID,
    (task_payload->>'related_car_id')::UUID,
    (task_payload->>'related_sale_id')::UUID,
    v_caller_id,
    assignee_ids[1],  -- first assignee for backward compat
    COALESCE(task_payload->>'recurrence_type', 'none'),
    COALESCE((task_payload->>'recurrence_interval')::INTEGER, 1),
    (task_payload->>'recurrence_end_date')::TIMESTAMPTZ
  )
  RETURNING id INTO v_new_task_id;

  -- Populate junction table (ON CONFLICT DO NOTHING handles the sync trigger
  -- which may have already inserted assignee[1] via assigned_to)
  FOREACH v_assignee_id IN ARRAY assignee_ids
  LOOP
    INSERT INTO public.task_assignees (task_id, user_id)
    VALUES (v_new_task_id, v_assignee_id)
    ON CONFLICT (task_id, user_id) DO NOTHING;
  END LOOP;

  RETURN v_new_task_id;
END;
$function$;

-- ── delete_contract_with_cascade ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_contract_with_cascade(p_contract_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
  v_was_signed_sales boolean := false;
  v_sales_types text[] := ARRAY['cvcs', 'cvc_cadru'];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  -- INV-54: tenant gate via profiles.
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
  END IF;


  -- Lock the contract for the duration of the transaction.
  SELECT id, contract_number, customer_id, car_id, document_type, status, deleted_at
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  IF v_contract.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Documentul este deja șters' USING ERRCODE = '42501';
  END IF;

  v_was_signed_sales :=
    v_contract.status = 'signed'
    AND v_contract.car_id IS NOT NULL
    AND v_contract.document_type = ANY(v_sales_types);

  -- ── Reverse cascade for signed sales contracts ────────────────────
  -- Calls the existing revert_sold_car_cascade RPC (SECURITY DEFINER,
  -- enforces its own tenant gate) plus the cars.status flip the JS
  -- caller used to do. Same transaction, so a failure here aborts the
  -- whole delete — the contract stays alive AND the car stays sold.
  IF v_was_signed_sales THEN
    PERFORM public.revert_sold_car_cascade(v_contract.car_id, v_dealership_id);

    UPDATE public.cars
       SET status = 'available'
     WHERE id = v_contract.car_id
       AND dealership_id = v_dealership_id;
  END IF;

  -- ── Soft-delete the contract ──────────────────────────────────────
  UPDATE public.contracts
     SET deleted_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_number', v_contract.contract_number,
    'customer_id', v_contract.customer_id,
    'car_id', v_contract.car_id,
    'document_type', v_contract.document_type,
    'was_signed_sales', v_was_signed_sales
  );
END;
$function$;

-- ── delete_invoice_cascade ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_invoice_cascade(p_invoice_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
  v_blockers JSONB;
BEGIN
  -- Tenant gate
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;


  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  -- Re-check blockers server-side
  v_blockers := public.get_invoice_delete_blockers(p_invoice_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'invoice has blockers — cannot delete' USING ERRCODE = '23503';
  END IF;

  -- Hard delete. FK CASCADE handles invoice_lines + invoice_notes.
  DELETE FROM public.invoices WHERE id = p_invoice_id;
END;
$function$;

-- ── delete_sale_cascade ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_sale_cascade(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_sale RECORD;
  v_counts JSONB;
  v_blockers JSONB;
  v_storage_prefix TEXT;
  v_deleted_storage INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.sales')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.sales';
  END IF;


  SELECT id, dealership_id, customer_id, car_id, status
  INTO v_sale
  FROM public.sales
  WHERE id = p_sale_id;

  IF v_sale.id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale.dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_sale_delete_blockers(p_sale_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Vânzarea are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked',
      (SELECT COUNT(*) FROM public.invoices
       WHERE sale_id = p_sale_id AND deleted_at IS NULL)
  ) INTO v_counts;

  v_storage_prefix := v_dealership_id::text || '/sales/' || p_sale_id::text || '/';

  BEGIN
    WITH deleted AS (
      DELETE FROM storage.objects
      WHERE bucket_id = 'sale-files'
        AND name LIKE v_storage_prefix || '%'
      RETURNING 1
    )
    SELECT COUNT(*) INTO v_deleted_storage FROM deleted;
  EXCEPTION WHEN insufficient_privilege THEN
    v_deleted_storage := -1;
  END;

  -- ── AUDIT FIRST, then DELETE ────────────────────────────────────────────
  -- trg_activity_log_set_sale_id auto-populates activity_log.sale_id when
  -- entity_type IN ('sale','sales'). Inserting BEFORE the DELETE keeps the
  -- FK reference valid; ON DELETE SET NULL nulls it once the sale is gone.
  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'sale_deleted', 'sales', p_sale_id,
    v_sale.customer_id, v_sale.car_id,
    'Vânzare ștearsă (' || v_sale.status || ')',
    v_counts || jsonb_build_object('storage_objects', v_deleted_storage)
  );

  DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;
  DELETE FROM public.communication_logs WHERE sale_id = p_sale_id;
  DELETE FROM public.sales WHERE id = p_sale_id;

  RETURN v_counts || jsonb_build_object('storage_objects', v_deleted_storage);
END;
$function$;

-- ── delete_service_order_cascade ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_service_order_cascade(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_order_number text;
  v_car_id uuid;
  v_blocking_invoices int;
  v_photo_paths text[];
  v_document_urls text[];
  v_document_paths text[];
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'service order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  -- Lock the parent row + tenant-gate in one shot.
  SELECT dealership_id, order_number, car_id
    INTO v_order_dealership, v_order_number, v_car_id
  FROM public.service_orders WHERE id = p_id FOR UPDATE;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- BLOCKER: if invoices reference this order, refuse with a clear error.
  -- (DB would also reject via FK NO ACTION, but the message would be opaque.)
  SELECT COUNT(*) INTO v_blocking_invoices
    FROM public.invoices WHERE service_order_id = p_id;
  IF v_blocking_invoices > 0 THEN
    RAISE EXCEPTION
      'Există % factură/facturi legate de această comandă. Storno-ează sau dezleagă-le mai întâi.',
      v_blocking_invoices
      USING ERRCODE = 'P0001', HINT = 'BLOCKED_BY_INVOICES';
  END IF;

  -- Collect storage references BEFORE the cascade nukes the child rows.
  SELECT array_agg(storage_path) INTO v_photo_paths
    FROM public.service_photos WHERE service_order_id = p_id;

  -- For service_documents the storage_path column isn't persisted yet (see
  -- SVC-D6 in the audit register). Return file_url and let the client extract
  -- the bucket path. Keeps cleanup best-effort.
  SELECT array_agg(file_url) INTO v_document_urls
    FROM public.service_documents WHERE service_order_id = p_id;
  v_document_paths := v_document_urls;

  -- Hard-delete. Children cascade via FK ON DELETE CASCADE.
  -- test_drive_incidents.service_order_id is set to NULL by the FK.
  -- activity_log entries are not FK-linked and stay as audit trail.
  DELETE FROM public.service_orders WHERE id = p_id;

  -- Breadcrumb in activity log (after delete is fine — no FK on entity_id).
  INSERT INTO public.activity_log (
    dealership_id, user_id, car_id,
    action_type, entity_type, entity_id, description, created_at
  ) VALUES (
    v_caller_dealership, auth.uid(), v_car_id,
    'service_deleted', 'service_orders', p_id,
    'Comandă service ștearsă: ' || COALESCE(v_order_number, '(fără număr)'),
    now()
  );

  RETURN jsonb_build_object(
    'order_number', v_order_number,
    'photo_paths', COALESCE(v_photo_paths, ARRAY[]::text[]),
    'document_urls', COALESCE(v_document_paths, ARRAY[]::text[])
  );
END;
$function$;

-- ── delete_team_message ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delete_team_message(p_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_message RECORD;
    v_caller_dealership_id UUID;
    v_caller_role TEXT;
BEGIN
    SELECT dealership_id INTO v_caller_dealership_id
    FROM profiles WHERE id = auth.uid();

    SELECT role INTO v_caller_role
    FROM user_roles WHERE user_id = auth.uid();
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership_id, 'module.messages')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.messages';
  END IF;


    SELECT id, sender_id, dealership_id INTO v_message
    FROM team_messages WHERE id = p_message_id;

    IF v_message.id IS NULL THEN
        RAISE EXCEPTION 'Message not found';
    END IF;

    IF v_message.sender_id != auth.uid()
       AND v_caller_role NOT IN ('owner', 'saas_admin') THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    IF v_message.dealership_id != v_caller_dealership_id THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    -- Delete mentions first (FK cascade would handle it, but be explicit)
    DELETE FROM team_message_mentions WHERE message_id = p_message_id;

    -- Hard delete the message
    DELETE FROM team_messages WHERE id = p_message_id;
END;
$function$;

-- ── mark_channel_read ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.mark_channel_read(p_channel_id uuid, p_last_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_dealership_id uuid;
BEGIN
    -- Plan tier gate (Slice 6) — resolve channel's dealership and check feature.
    SELECT dealership_id INTO v_dealership_id
    FROM public.team_channels WHERE id = p_channel_id;
    IF v_dealership_id IS NOT NULL
       AND NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.messages')) THEN
        RAISE EXCEPTION 'feature_not_in_plan'
          USING ERRCODE = '42501', HINT = 'module.messages';
    END IF;

    -- Verify the message belongs to this channel
    IF NOT EXISTS (
        SELECT 1 FROM team_messages
        WHERE id = p_last_message_id AND channel_id = p_channel_id
    ) THEN
        RETURN;
    END IF;

    UPDATE team_channel_members
    SET last_read_message_id = p_last_message_id
    WHERE channel_id = p_channel_id
      AND user_id = auth.uid()
      AND (
          last_read_message_id IS NULL
          OR (SELECT created_at FROM team_messages WHERE id = p_last_message_id)
             > (SELECT created_at FROM team_messages WHERE id = last_read_message_id)
      );
END;
$function$;

-- ── revert_contract_to_draft ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.revert_contract_to_draft(p_contract_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  -- INV-54: tenant gate via profiles.
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.documents')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.documents';
  END IF;


  SELECT id, status, original_pdf_path
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  IF v_contract.status <> 'generated' THEN
    RAISE EXCEPTION 'Documentul nu este în statusul "generat" (status actual: %).',
      v_contract.status USING ERRCODE = '42501';
  END IF;

  -- Flag the trigger to allow original_pdf_path → NULL inside this
  -- transaction. SET LOCAL keeps the GUC bound to this transaction
  -- only — the next call has to flip it again, and naked PATCHes from
  -- REST never set it.
  PERFORM set_config('app.allow_revert_pdf', 'true', true);

  UPDATE public.contracts
     SET status = 'draft',
         original_pdf_path = NULL,
         body_json = public.unfreeze_contract_chips(body_json),
         version = COALESCE(version, 0) + 1,
         updated_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
     AND status = 'generated';

  -- Return the previous path so the caller can hard-delete it from
  -- Storage. NULL is acceptable — caller no-ops the delete.
  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'new_status', 'draft',
    'archived_pdf_path', v_contract.original_pdf_path
  );
END;
$function$;

-- ── send_team_message ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.send_team_message(p_channel_id uuid, p_content text, p_reply_to_id uuid DEFAULT NULL::uuid, p_attachment_url text DEFAULT NULL::text, p_attachment_type text DEFAULT NULL::text, p_attachment_name text DEFAULT NULL::text, p_attachment_size_bytes bigint DEFAULT NULL::bigint, p_mention_user_ids uuid[] DEFAULT '{}'::uuid[], p_idempotency_key uuid DEFAULT NULL::uuid)
 RETURNS team_messages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_user_id UUID := auth.uid();
    v_dealership_id UUID;
    v_channel_type TEXT;
    v_user_role TEXT;
    v_message public.team_messages;
    v_mention_id UUID;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Caller's tenant
    SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = v_user_id;

    IF v_dealership_id IS NULL THEN
        RAISE EXCEPTION 'User has no dealership';
    END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.messages')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.messages';
  END IF;


    -- SQL-3: membership AND channel-dealership match. The join with
    -- team_channels ensures the caller's dealership owns the channel — a
    -- stray cross-tenant member row alone is no longer enough to write.
    IF NOT EXISTS (
        SELECT 1
        FROM public.team_channel_members m
        JOIN public.team_channels c ON c.id = m.channel_id
        WHERE m.channel_id = p_channel_id
          AND m.user_id = v_user_id
          AND c.dealership_id = v_dealership_id
    ) THEN
        RAISE EXCEPTION 'Not a member of this channel';
    END IF;

    -- Announcements gate (unchanged from 20260404200700)
    SELECT type INTO v_channel_type
    FROM public.team_channels WHERE id = p_channel_id;

    IF v_channel_type = 'announcements' THEN
        SELECT role INTO v_user_role
        FROM public.user_roles
        WHERE user_id = v_user_id
          AND role IN ('owner', 'saas_admin')
        LIMIT 1;

        IF v_user_role IS NULL THEN
            RAISE EXCEPTION 'Only owner can post in announcements';
        END IF;
    END IF;

    -- Content validation (unchanged)
    IF char_length(COALESCE(p_content, '')) = 0 AND p_attachment_url IS NULL THEN
        RAISE EXCEPTION 'Message content or attachment required';
    END IF;

    IF char_length(COALESCE(p_content, '')) > 4000 THEN
        RAISE EXCEPTION 'Message too long (max 4000 chars)';
    END IF;

    -- SQL-4: validate reply_to_id belongs to the same (channel, dealership)
    IF p_reply_to_id IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.team_messages
            WHERE id = p_reply_to_id
              AND channel_id = p_channel_id
              AND dealership_id = v_dealership_id
              AND deleted_at IS NULL
        ) THEN
            RAISE EXCEPTION 'Reply target invalid';
        END IF;
    END IF;

    -- Idempotency: race-safe upsert (unchanged from 20260404200700)
    INSERT INTO public.team_messages (
        channel_id, sender_id, dealership_id, content,
        reply_to_id, attachment_url, attachment_type,
        attachment_name, attachment_size_bytes, idempotency_key
    ) VALUES (
        p_channel_id, v_user_id, v_dealership_id, COALESCE(p_content, ''),
        p_reply_to_id, p_attachment_url, p_attachment_type,
        p_attachment_name, p_attachment_size_bytes, p_idempotency_key
    )
    ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
    RETURNING * INTO v_message;

    -- Conflict path (idempotency hit) — return existing scoped to caller
    IF v_message IS NULL AND p_idempotency_key IS NOT NULL THEN
        SELECT * INTO v_message FROM public.team_messages
        WHERE idempotency_key = p_idempotency_key
          AND sender_id = v_user_id
          AND channel_id = p_channel_id;

        IF v_message IS NULL THEN
            RAISE EXCEPTION 'Idempotency conflict';
        END IF;

        RETURN v_message;
    END IF;

    -- Mentions (unchanged behavior)
    IF array_length(p_mention_user_ids, 1) > 0 THEN
        FOREACH v_mention_id IN ARRAY p_mention_user_ids
        LOOP
            IF EXISTS (
                SELECT 1 FROM public.team_channel_members
                WHERE channel_id = p_channel_id AND user_id = v_mention_id
            ) THEN
                INSERT INTO public.team_message_mentions (message_id, user_id, dealership_id)
                VALUES (v_message.id, v_mention_id, v_dealership_id)
                ON CONFLICT DO NOTHING;
            END IF;
        END LOOP;
    END IF;

    RETURN v_message;
END;
$function$;

-- ── update_service_order_atomic ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_service_order_atomic(p_id uuid, p_updates jsonb, p_items jsonb DEFAULT NULL::jsonb, p_parts jsonb DEFAULT NULL::jsonb)
 RETURNS service_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_car_id uuid;
  v_branch_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_order_dealership
  FROM public.service_orders WHERE id = p_id;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized or order not found' USING ERRCODE = '42501';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.service')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.service';
  END IF;


  IF p_updates ? 'status' THEN
    RAISE EXCEPTION 'status must be changed via change_service_status RPC'
      USING ERRCODE = '42501', HINT = 'SERVICE_STATUS_USE_RPC';
  END IF;

  IF p_updates ? 'car_id' THEN
    v_car_id := NULLIF(p_updates->>'car_id', '')::uuid;
    IF v_car_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.cars
      WHERE id = v_car_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'car_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
      END IF;
    END IF;
  END IF;

  IF p_updates ? 'branch_id' THEN
    v_branch_id := NULLIF(p_updates->>'branch_id', '')::uuid;
    IF v_branch_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.branches
      WHERE id = v_branch_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'branch_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_BRANCH_ID';
      END IF;
    END IF;
  END IF;

  IF p_updates ? 'mechanic_id' THEN
    v_mechanic_id := NULLIF(p_updates->>'mechanic_id', '')::uuid;
    IF v_mechanic_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.profiles
      WHERE id = v_mechanic_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
      END IF;
    END IF;
  END IF;

  UPDATE public.service_orders SET
    car_id               = CASE WHEN p_updates ? 'car_id'
                                THEN NULLIF(p_updates->>'car_id', '')::uuid
                                ELSE car_id END,
    mechanic_id          = CASE WHEN p_updates ? 'mechanic_id'
                                THEN NULLIF(p_updates->>'mechanic_id', '')::uuid
                                ELSE mechanic_id END,
    mechanic_text        = CASE WHEN p_updates ? 'mechanic_text'
                                THEN p_updates->>'mechanic_text'
                                ELSE mechanic_text END,
    title                = CASE WHEN p_updates ? 'title'
                                THEN p_updates->>'title'
                                ELSE title END,
    priority             = CASE WHEN p_updates ? 'priority'
                                THEN p_updates->>'priority'
                                ELSE priority END,
    reception_date       = CASE WHEN p_updates ? 'reception_date'
                                THEN NULLIF(p_updates->>'reception_date', '')::timestamptz
                                ELSE reception_date END,
    estimated_completion = CASE WHEN p_updates ? 'estimated_completion'
                                THEN NULLIF(p_updates->>'estimated_completion', '')::timestamptz
                                ELSE estimated_completion END,
    completed_at         = CASE WHEN p_updates ? 'completed_at'
                                THEN NULLIF(p_updates->>'completed_at', '')::timestamptz
                                ELSE completed_at END,
    km_at_reception      = CASE WHEN p_updates ? 'km_at_reception'
                                THEN NULLIF(p_updates->>'km_at_reception', '')::int
                                ELSE km_at_reception END,
    client_request       = CASE WHEN p_updates ? 'client_request'
                                THEN p_updates->>'client_request'
                                ELSE client_request END,
    warranty_until       = CASE WHEN p_updates ? 'warranty_until'
                                THEN NULLIF(p_updates->>'warranty_until', '')::timestamptz
                                ELSE warranty_until END,
    currency             = CASE WHEN p_updates ? 'currency'
                                THEN p_updates->>'currency'
                                ELSE currency END,
    exchange_rate        = CASE WHEN p_updates ? 'exchange_rate'
                                THEN NULLIF(p_updates->>'exchange_rate', '')::numeric
                                ELSE exchange_rate END,
    branch_id            = CASE WHEN p_updates ? 'branch_id'
                                THEN NULLIF(p_updates->>'branch_id', '')::uuid
                                ELSE branch_id END
  WHERE id = p_id
  RETURNING * INTO v_order;

  IF p_items IS NOT NULL THEN
    DELETE FROM public.service_items WHERE service_order_id = p_id;
    IF jsonb_array_length(p_items) > 0 THEN
      INSERT INTO public.service_items (
        service_order_id, description, item_type,
        quantity, unit_price, total_price, sort_order
      )
      SELECT
        p_id,
        elem->>'description',
        COALESCE(elem->>'item_type', 'labor'),
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  IF p_parts IS NOT NULL THEN
    DELETE FROM public.service_parts WHERE service_order_id = p_id;
    IF jsonb_array_length(p_parts) > 0 THEN
      INSERT INTO public.service_parts (
        service_order_id, part_name, part_number,
        quantity, unit_price, total_price,
        supplier, sort_order
      )
      SELECT
        p_id,
        elem->>'part_name',
        elem->>'part_number',
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        elem->>'supplier',
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = p_id;
  RETURN v_order;
END;
$function$;

-- ── update_task_assignees ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_task_assignees(p_task_id uuid, p_assignee_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_caller_id UUID := auth.uid();
BEGIN
  -- Validate at least one assignee
  IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Lock the task row to prevent concurrent modifications
  SELECT dealership_id INTO v_dealership_id
  FROM tasks WHERE id = p_task_id FOR UPDATE;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.tasks')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.tasks';
  END IF;


  -- Verify caller belongs to SAME dealership AND is creator or owner
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = v_caller_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = p_task_id
      AND (t.created_by = v_caller_id OR is_dealership_owner(v_caller_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized to modify assignees';
  END IF;

  -- Remove assignees no longer in the list
  DELETE FROM task_assignees
  WHERE task_id = p_task_id
    AND user_id <> ALL(p_assignee_ids);

  -- Add new assignees
  INSERT INTO task_assignees (task_id, user_id)
  SELECT p_task_id, unnest(p_assignee_ids)
  ON CONFLICT (task_id, user_id) DO NOTHING;

  -- Keep assigned_to column in sync (first assignee) during transition
  UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
END;
$function$;

-- ── update_task_with_assignees ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_task_with_assignees(p_task_id uuid, p_updates jsonb, p_assignee_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
BEGIN
  -- Verify caller can update this task (same logic as RLS UPDATE policy)
  SELECT dealership_id INTO v_dealership_id
  FROM tasks
  WHERE id = p_task_id
    AND dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
    AND (created_by = auth.uid() OR is_dealership_owner(auth.uid()));

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized to update this task';
  END IF;
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.tasks')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.tasks';
  END IF;


  -- Update task fields from JSONB (only non-null keys)
  UPDATE tasks SET
    title = COALESCE(p_updates->>'title', title),
    description = CASE WHEN p_updates ? 'description' THEN p_updates->>'description' ELSE description END,
    task_type = COALESCE(p_updates->>'task_type', task_type),
    priority = COALESCE(p_updates->>'priority', priority),
    status = COALESCE(p_updates->>'status', status),
    due_date = CASE WHEN p_updates ? 'due_date' THEN (p_updates->>'due_date')::timestamptz ELSE due_date END,
    related_customer_id = CASE WHEN p_updates ? 'related_customer_id' THEN (p_updates->>'related_customer_id')::uuid ELSE related_customer_id END,
    related_car_id = CASE WHEN p_updates ? 'related_car_id' THEN (p_updates->>'related_car_id')::uuid ELSE related_car_id END,
    recurrence_type = COALESCE(p_updates->>'recurrence_type', recurrence_type),
    recurrence_interval = CASE WHEN p_updates ? 'recurrence_interval' THEN (p_updates->>'recurrence_interval')::int ELSE recurrence_interval END,
    recurrence_end_date = CASE WHEN p_updates ? 'recurrence_end_date' THEN (p_updates->>'recurrence_end_date')::timestamptz ELSE recurrence_end_date END,
    completed_at = CASE
      WHEN p_updates->>'status' = 'completed' THEN COALESCE(completed_at, NOW())
      WHEN p_updates->>'status' IS NOT NULL AND p_updates->>'status' != 'completed' THEN NULL
      ELSE completed_at
    END,
    updated_at = NOW()
  WHERE id = p_task_id;

  -- Update assignees if provided
  IF p_assignee_ids IS NOT NULL THEN
    IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
      RAISE EXCEPTION 'At least one assignee is required';
    END IF;

    -- Remove old assignees
    DELETE FROM task_assignees
    WHERE task_id = p_task_id
      AND user_id != ALL(p_assignee_ids);

    -- Add new assignees
    INSERT INTO task_assignees (task_id, user_id)
    SELECT p_task_id, unnest(p_assignee_ids)
    ON CONFLICT (task_id, user_id) DO NOTHING;

    -- Keep assigned_to in sync (transition period)
    UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
  END IF;

  RETURN p_task_id;
END;
$function$;
