-- Vanzari (Sales) audit — Slice 4 (data integrity polish — DEFINER triggers)
--
-- Closes:
--   V-S6  HIGH  — auto_generate_deal_drafts: belt-and-suspenders dealership-
--                 change guard at the top (Slice 1's _sales_block_dealership_
--                 change trigger blocks the gate, but a defensive RAISE here
--                 makes intent explicit even if that trigger were ever
--                 disabled by mistake).
--   V-S15 MED   — auto_generate_deal_drafts: COALESCE(auth.uid(), NEW.agent_id)
--                 for `created_by` so trigger-time inserts (e.g. async
--                 fn_pipeline_won_to_sale path where auth.uid() is NULL)
--                 still attribute the draft to the agent.
--   V-S16 MED   — fn_pipeline_won_to_sale: propagate branch_id from the
--                 sales_pipeline row to the created sales row. Without this,
--                 every won deal lands branch_id NULL → drops out of branch
--                 filters in SalesIndex.
--   V-S18 MED   — auto_advance_lead_status: scope both UPDATE customers
--                 statements to the same dealership (defense-in-depth on top
--                 of RLS — keeps a malformed insert with a cross-tenant
--                 customer_id from updating the wrong customer).
--
-- Bodies preserved 1:1 from `pg_get_functiondef` snapshot 2026-05-01 except
-- for the targeted edits called out above. Diff-review mandatory.

BEGIN;

-- =====================================================================
-- V-S6 + V-S15 — auto_generate_deal_drafts
-- =====================================================================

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
        NEW.dealership_id, NEW.customer_id, NEW.car_id, 'cvcs',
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

-- =====================================================================
-- V-S16 — fn_pipeline_won_to_sale: propagate branch_id
-- =====================================================================

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Tenant guard: verify dealership_id is a real dealership before insert.
  IF NOT EXISTS (
    SELECT 1 FROM public.dealerships WHERE id = NEW.dealership_id
  ) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %',
      NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  -- V-S16 — propagate branch_id so the synthesized sale stays in the same
  -- branch as the originating deal. Without this, won deals dropped out of
  -- SalesIndex's branch filter and showed up as "branch unassigned".
  INSERT INTO public.sales (
    dealership_id, branch_id, pipeline_deal_id,
    car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.branch_id, NEW.id,
    NEW.car_id, NEW.customer_id, NEW.assigned_to,
    COALESCE(NEW.expected_price, 0), NOW()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING;

  RETURN NEW;
END;
$function$;

-- =====================================================================
-- V-S18 — auto_advance_lead_status: dealership_id scoping
-- =====================================================================

CREATE OR REPLACE FUNCTION public.auto_advance_lead_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Rule: Deal created → lead becomes 'activ' (only if currently 'nou')
  -- V-S18 — defense-in-depth dealership filter so a malformed insert with a
  -- cross-tenant customer_id can't accidentally update someone else's lead.
  IF TG_OP = 'INSERT' THEN
    UPDATE public.customers
    SET lead_status = 'activ'
    WHERE id = NEW.customer_id
      AND dealership_id = NEW.dealership_id
      AND lead_status = 'nou';
  END IF;

  -- Rule: Deal delivered → lead becomes 'client' (forward-only)
  IF TG_OP = 'UPDATE'
     AND NEW.status IN ('delivered', 'livrat')
     AND OLD.status NOT IN ('delivered', 'livrat')
  THEN
    UPDATE public.customers
    SET lead_status = 'client'
    WHERE id = NEW.customer_id
      AND dealership_id = NEW.dealership_id
      AND lead_status IN ('nou', 'activ', 'de_recontactat');
  END IF;

  RETURN NEW;
END;
$function$;

COMMIT;
