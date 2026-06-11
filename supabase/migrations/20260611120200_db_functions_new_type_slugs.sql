-- =====================================================================
-- Documente default — DB functions/trigger updated to the new type slugs.
--
-- ⚠️ SHIP-TIME ONLY: apply this migration TOGETHER with the registry
-- reseed (20260611120100_document_module_foundations.sql) and the prod
-- wipe (plan Task 20). Applying it early would point live triggers/RPCs
-- at slugs ('cvc_cadru' inserts, 'cvc_national' filters) that the old
-- registry/data still treat as cvcs-world — orphaning HardTech's
-- existing drafts mid-rollout.
--
-- Each function below is the LATEST live body copied VERBATIM from the
-- migration noted in its section header, with ONLY these changes:
--   * 'cvcs' contract inserts                → 'cvc_cadru'
--   * document_type IN ('cvcs','cvc_cadru')  → IN ('cvc_cadru','cvc_national')
--     (incl. the ARRAY['cvcs','cvc_cadru'] form)
--   * generate_contract_number CASE gains WHEN 'gdpr' THEN 'GDPR' and
--     WHEN 'cvc_national' THEN 'CVCN' (existing prefixes untouched)
--
-- Completeness sweep (rg "'cvcs'|'ditl_inreg'|'ditl_scot'|'atestare'")
-- found two LIVE objects beyond the plan's Task 2bis list — both patched
-- here:
--   * revert_sold_car_cascade (latest body 20260320200000) — two
--     IN ('cvcs','cvc_cadru') filters
--   * contracts.document_type column DEFAULT 'cvcs' (20260203154848) —
--     retired slug as default; switched to 'cvc_cadru'
-- The plan's listed report-RPC bodies (20260301100000/100001,
-- 20260302100000) are superseded history: the latest get_top_brands_sold
-- (20260514150000) counts sold cars and the latest get_dealership_stats
-- (20260428260000) sums all signed contracts — neither filters on
-- document_type anymore, so they need no patch.
--
-- CREATE OR REPLACE preserves each function's existing ACLs and the
-- triggers bound to it — no GRANT/TRIGGER DDL is repeated here.
-- =====================================================================
BEGIN;

-- ── 0. contracts.document_type default — 'cvcs' is retired ──────────────────
-- (live default since 20260203154848; every code path sets document_type
-- explicitly, but the default must not reference a slug outside the registry)
ALTER TABLE public.contracts
  ALTER COLUMN document_type SET DEFAULT 'cvc_cadru';

-- ── 1. auto_generate_deal_drafts — latest body: 20260501170000 ──────────────
-- (trigger on sales status; the 'cvcs' draft insert becomes 'cvc_cadru')
CREATE OR REPLACE FUNCTION public.auto_generate_deal_drafts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_contract_id UUID;
  v_customer_name TEXT;
  v_dealer_name TEXT;
  v_dealer_cui TEXT;
  v_actor UUID;  -- V-S15: defensive resolution of created_by
BEGIN
  -- V-S6 — defensive guard. _sales_block_dealership_change (Slice 1) already
  -- blocks the UPDATE; this stops the trigger body from running anyway, even
  -- if that trigger is ever dropped/disabled by mistake.
  IF TG_OP = 'UPDATE' AND NEW.dealership_id IS DISTINCT FROM OLD.dealership_id THEN
    RAISE EXCEPTION 'auto_generate_deal_drafts: dealership_id is immutable on sales (got % → %)',
      OLD.dealership_id, NEW.dealership_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- V-S15 — fallback to NEW.agent_id when auth.uid() is NULL (e.g. when this
  -- trigger fires inside fn_pipeline_won_to_sale via an async pipeline path).
  v_actor := COALESCE(auth.uid(), NEW.agent_id);

  -- ── Deal → castigat (won): Create contract draft + proforma invoice ──
  IF NEW.status IN ('castigat', 'waiting_payment')
     AND OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat')
  THEN
    -- Only create contract if deal has no contract yet AND has a car assigned
    IF NEW.contract_id IS NULL AND NEW.car_id IS NOT NULL THEN
      INSERT INTO public.contracts (
        dealership_id, customer_id, car_id, document_type,
        sale_price, status, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.car_id, 'cvc_cadru',
        COALESCE(NEW.sale_price, 0), 'draft', v_actor
      )
      RETURNING id INTO v_contract_id;

      -- Link the contract back to the sale
      UPDATE public.sales
      SET contract_id = v_contract_id
      WHERE id = NEW.id;
    END IF;

    -- Create proforma invoice (idempotent: check sale_id)
    IF NOT EXISTS (
      SELECT 1 FROM public.invoices
      WHERE sale_id = NEW.id AND invoice_type = 'proforma'
    ) THEN
      -- Fetch customer name
      SELECT COALESCE(
        NULLIF(company_name, ''),
        CONCAT_WS(' ', first_name, last_name),
        'N/A'
      ) INTO v_customer_name
      FROM public.customers
      WHERE id = NEW.customer_id;

      -- Fetch dealership info
      SELECT company_name, cui
      INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships
      WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type,
        invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        ROUND(COALESCE(NEW.sale_price, 0) / 1.19, 2),
        ROUND(COALESCE(NEW.sale_price, 0) - (COALESCE(NEW.sale_price, 0) / 1.19), 2),
        COALESCE(NEW.sale_price, 0),
        v_actor
      );
    END IF;
  END IF;

  -- ── Deal → livrat/delivered: Create final (standard) invoice draft ──
  IF NEW.status IN ('livrat', 'delivered')
     AND OLD.status NOT IN ('livrat', 'delivered')
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.invoices
      WHERE sale_id = NEW.id AND invoice_type = 'standard'
    ) THEN
      -- Fetch customer name
      SELECT COALESCE(
        NULLIF(company_name, ''),
        CONCAT_WS(' ', first_name, last_name),
        'N/A'
      ) INTO v_customer_name
      FROM public.customers
      WHERE id = NEW.customer_id;

      -- Fetch dealership info
      SELECT company_name, cui
      INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships
      WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type,
        invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        ROUND(COALESCE(NEW.sale_price, 0) / 1.19, 2),
        ROUND(COALESCE(NEW.sale_price, 0) - (COALESCE(NEW.sale_price, 0) / 1.19), 2),
        COALESCE(NEW.sale_price, 0),
        v_actor
      );
    END IF;
  END IF;

  -- ── Deal → pierdut/cancelled: Cancel draft documents ──
  IF NEW.status IN ('pierdut', 'cancelled')
     AND OLD.status NOT IN ('pierdut', 'cancelled')
  THEN
    -- Cancel draft contracts linked via sales.contract_id
    IF NEW.contract_id IS NOT NULL THEN
      UPDATE public.contracts
      SET status = 'cancelled'
      WHERE id = NEW.contract_id AND status = 'draft';
    END IF;

    -- Cancel draft invoices (only drafts)
    UPDATE public.invoices
    SET anaf_status = 'cancelled'
    WHERE sale_id = NEW.id
      AND anaf_status = 'draft';
  END IF;

  RETURN NEW;
END;
$function$;

-- ── 2. generate_contract_number — latest body: 20260310100000 ───────────────
-- (BEFORE INSERT trigger fn; CASE gains 'gdpr'/'cvc_national' prefixes)
CREATE OR REPLACE FUNCTION public.generate_contract_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_max_seq INTEGER;
BEGIN
  v_year := EXTRACT(YEAR FROM now())::TEXT;

  v_prefix := CASE NEW.document_type
    WHEN 'cvcs' THEN 'CVC'
    WHEN 'test_drive' THEN 'TD'
    WHEN 'cvc_cadru' THEN 'CC'
    WHEN 'oferta' THEN 'OFR'
    WHEN 'anexa_spec' THEN 'ANX'
    WHEN 'ditl_inreg' THEN 'DIN'
    WHEN 'ditl_scot' THEN 'DSC'
    WHEN 'atestare' THEN 'ATF'
    WHEN 'pvr' THEN 'PVR'
    WHEN 'gdpr' THEN 'GDPR'
    WHEN 'cvc_national' THEN 'CVCN'
    ELSE 'DOC'
  END;

  -- Advisory lock prevents concurrent inserts from getting same number
  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.dealership_id::TEXT || NEW.document_type || v_year)
  );

  -- Find max existing sequence for this dealership/type/year
  SELECT COALESCE(MAX(
    CASE
      WHEN contract_number ~ ('^' || v_prefix || '-' || v_year || '-[0-9]+$')
      THEN CAST(SUBSTRING(contract_number FROM '[0-9]+$') AS INTEGER)
      ELSE 0
    END
  ), 0) INTO v_max_seq
  FROM public.contracts
  WHERE dealership_id = NEW.dealership_id
    AND document_type = NEW.document_type;

  NEW.contract_number := v_prefix || '-' || v_year || '-' || LPAD((v_max_seq + 1)::TEXT, 6, '0');

  RETURN NEW;
END;
$$;

-- ── 3. _validate_pipeline_stage_transition — latest body: 20260505180000 ────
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
           AND document_type IN ('cvc_cadru', 'cvc_national')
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

-- ── 4. get_signed_contract_revert_impact — latest body: 20260505170000 ──────
-- (the cancel_signed_contract in that file is superseded — see section 6)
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
       AND document_type IN ('cvc_cadru', 'cvc_national')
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

-- ── 5. get_monthly_sales — latest body: 20260514160000 ──────────────────────
CREATE OR REPLACE FUNCTION public.get_monthly_sales(p_dealership_id UUID)
RETURNS TABLE (
  month_label TEXT,
  total_sales BIGINT,
  total_revenue NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    pg_catalog.to_char(m.month_start, 'Mon YYYY') AS month_label,
    COALESCE(pg_catalog.count(c.id), 0)::BIGINT AS total_sales,
    COALESCE(pg_catalog.sum(c.sale_price), 0)::NUMERIC AS total_revenue
  FROM pg_catalog.generate_series(
    pg_catalog.date_trunc('month', pg_catalog.now()) - INTERVAL '11 months',
    pg_catalog.date_trunc('month', pg_catalog.now()),
    INTERVAL '1 month'
  ) AS m(month_start)
  LEFT JOIN public.contracts c
    ON c.dealership_id = p_dealership_id
   AND c.deleted_at IS NULL
   AND c.document_type IN ('cvc_cadru', 'cvc_national')
   AND c.status = 'signed'
   AND c.signed_date IS NOT NULL
   AND c.signed_date::DATE >= m.month_start::DATE
   AND c.signed_date::DATE <  (m.month_start + INTERVAL '1 month')::DATE
  GROUP BY m.month_start
  ORDER BY m.month_start ASC;
END;
$$;

-- ── 6. cancel_signed_contract — latest body: 20260520130000 ─────────────────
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
       AND document_type IN ('cvc_cadru', 'cvc_national')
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

-- ── 7. change_sale_status — latest body: 20260520130000 ─────────────────────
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
      AND document_type IN ('cvc_cadru', 'cvc_national')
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

-- ── 8. delete_contract_with_cascade — latest body: 20260520130000 ───────────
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
  v_sales_types text[] := ARRAY['cvc_cadru', 'cvc_national'];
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

-- ── 9. revert_sold_car_cascade — latest body: 20260320200000 ────────────────
-- (NOT in the plan's Task 2bis list — surfaced by the completeness sweep)
CREATE OR REPLACE FUNCTION public.revert_sold_car_cascade(
    p_car_id UUID,
    p_dealership_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_customer_id UUID;
    v_deals_reverted INTEGER := 0;
    v_contracts_revoked INTEGER := 0;
    v_other_signed INTEGER := 0;
    v_customer_reverted BOOLEAN := false;
    v_result JSONB;
BEGIN
    -- Authorization: verify caller belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Unauthorized: user does not belong to dealership';
    END IF;

    -- Lock the car row and get customer_id
    SELECT sold_to INTO v_customer_id
    FROM cars WHERE id = p_car_id FOR UPDATE;

    -- Step 0: Clear sold_at and sold_to on the car (caller sets status separately)
    UPDATE cars
    SET sold_at = NULL, sold_to = NULL
    WHERE id = p_car_id AND dealership_id = p_dealership_id;

    -- Step 1: Find and revoke any signed sales contracts linked to this car
    UPDATE contracts
    SET status = 'cancelled'
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'signed'
      AND document_type IN ('cvc_cadru', 'cvc_national');

    GET DIAGNOSTICS v_contracts_revoked = ROW_COUNT;

    -- Step 2: Revert pipeline deals for this car from castigat → negociere
    UPDATE sales_pipeline
    SET stage = 'negociere',
        probability_percentage = 50,
        stage_changed_at = NOW(),
        closed_date = NULL
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND stage = 'castigat';

    GET DIAGNOSTICS v_deals_reverted = ROW_COUNT;

    -- Step 3: Revert customer to activ ONLY if they have no other signed sales contracts
    IF v_customer_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_other_signed
        FROM contracts
        WHERE customer_id = v_customer_id
          AND dealership_id = p_dealership_id
          AND status = 'signed'
          AND document_type IN ('cvc_cadru', 'cvc_national')
          AND car_id != p_car_id;

        IF v_other_signed = 0 THEN
            UPDATE customers
            SET lead_status = 'activ'
            WHERE id = v_customer_id
              AND dealership_id = p_dealership_id
              AND lead_status = 'client';

            v_customer_reverted := true;
        END IF;
    END IF;

    v_result := jsonb_build_object(
        'contracts_revoked', v_contracts_revoked,
        'deals_reverted', v_deals_reverted,
        'customer_reverted', v_customer_reverted,
        'customer_id', v_customer_id
    );

    RETURN v_result;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
