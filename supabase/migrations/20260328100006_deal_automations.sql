-- ============================================================
-- Deal Automations — DB Triggers for stage transitions
-- ============================================================

-- Helper: Get the count of delivered deals for a customer
CREATE OR REPLACE FUNCTION public.get_delivered_deals_count(p_customer_id UUID)
RETURNS INTEGER AS $$
  SELECT COUNT(*)::INTEGER
  FROM public.sales
  WHERE customer_id = p_customer_id
    AND status IN ('delivered', 'livrat');
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- ============================================================
-- 1. Lead Status Automation (forward-only)
-- ============================================================
-- Lead statuses: nou → activ → client → (inactiv, de_recontactat, refuzat)
-- Forward direction: nou → activ → client
-- Deal created → 'activ' (if currently 'nou')
-- Deal delivered → 'client' (if not already 'client')

CREATE OR REPLACE FUNCTION public.auto_advance_lead_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_status TEXT;
BEGIN
  -- Get current lead status
  SELECT lead_status INTO v_current_status
  FROM public.customers
  WHERE id = NEW.customer_id;

  -- Rule: Deal created → lead becomes 'activ' (only if currently 'nou')
  IF TG_OP = 'INSERT' AND v_current_status = 'nou' THEN
    UPDATE public.customers
    SET lead_status = 'activ'
    WHERE id = NEW.customer_id;
  END IF;

  -- Rule: Deal delivered → lead becomes 'client' (forward-only: from nou or activ)
  IF TG_OP = 'UPDATE'
     AND NEW.status IN ('delivered', 'livrat')
     AND OLD.status NOT IN ('delivered', 'livrat')
     AND v_current_status IN ('nou', 'activ', 'de_recontactat')
  THEN
    UPDATE public.customers
    SET lead_status = 'client'
    WHERE id = NEW.customer_id;
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger on INSERT (deal created)
DROP TRIGGER IF EXISTS trg_auto_advance_lead_on_insert ON public.sales;
CREATE TRIGGER trg_auto_advance_lead_on_insert
  AFTER INSERT ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_advance_lead_status();

-- Trigger on UPDATE of status
DROP TRIGGER IF EXISTS trg_auto_advance_lead_on_update ON public.sales;
CREATE TRIGGER trg_auto_advance_lead_on_update
  AFTER UPDATE OF status ON public.sales
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.auto_advance_lead_status();

-- ============================================================
-- 2. Car Status Management
-- ============================================================
-- Car statuses: available, reserved, sold, in_transit

CREATE OR REPLACE FUNCTION public.auto_manage_car_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Skip if no car assigned
  IF NEW.car_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Deal → castigat/waiting_payment (won): Car → reserved
  IF NEW.status IN ('castigat', 'waiting_payment')
     AND OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat')
  THEN
    UPDATE public.cars
    SET status = 'reserved'
    WHERE id = NEW.car_id AND status = 'available';
  END IF;

  -- Deal → livrat/delivered: Car → sold
  IF NEW.status IN ('livrat', 'delivered')
     AND OLD.status NOT IN ('livrat', 'delivered')
  THEN
    UPDATE public.cars
    SET status = 'sold'
    WHERE id = NEW.car_id;
  END IF;

  -- Deal → pierdut/cancelled: Car → available (if no other active deal)
  IF NEW.status IN ('pierdut', 'cancelled')
     AND OLD.status NOT IN ('pierdut', 'cancelled')
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.sales
      WHERE car_id = NEW.car_id
        AND id != NEW.id
        AND status NOT IN ('pierdut', 'cancelled', 'delivered', 'livrat')
    ) THEN
      UPDATE public.cars
      SET status = 'available'
      WHERE id = NEW.car_id AND status = 'reserved';
    END IF;
  END IF;

  -- Regression from won stages to pre-decision: release car
  IF NEW.status IN ('prospect', 'calificat', 'oferta', 'negociere')
     AND OLD.status IN ('castigat', 'waiting_payment', 'preparation',
                         'documents', 'ready', 'pregatire_livrare')
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.sales
      WHERE car_id = NEW.car_id
        AND id != NEW.id
        AND status NOT IN ('pierdut', 'cancelled', 'delivered', 'livrat')
    ) THEN
      UPDATE public.cars
      SET status = 'available'
      WHERE id = NEW.car_id AND status = 'reserved';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_manage_car_status ON public.sales;
CREATE TRIGGER trg_auto_manage_car_status
  AFTER UPDATE OF status ON public.sales
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.auto_manage_car_status();

-- ============================================================
-- 3. Auto-generate Draft Documents (Idempotent)
-- ============================================================
-- contracts: no sale_id column — relationship is sales.contract_id → contracts.id
-- contracts requires: contract_number (auto-generated), sale_price (NOT NULL), car_id (NOT NULL)
-- invoices requires: invoice_number (auto-generated), customer_name, supplier_name, supplier_cui (all NOT NULL)

CREATE OR REPLACE FUNCTION public.auto_generate_deal_drafts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_contract_id UUID;
  v_customer_name TEXT;
  v_dealer_name TEXT;
  v_dealer_cui TEXT;
BEGIN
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
        COALESCE(NEW.sale_price, 0), 'draft', auth.uid()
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
        anaf_status, customer_name, supplier_name, supplier_cui,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        ROUND(COALESCE(NEW.sale_price, 0) / 1.19, 2),
        ROUND(COALESCE(NEW.sale_price, 0) - (COALESCE(NEW.sale_price, 0) / 1.19), 2),
        COALESCE(NEW.sale_price, 0),
        auth.uid()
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
        anaf_status, customer_name, supplier_name, supplier_cui,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        ROUND(COALESCE(NEW.sale_price, 0) / 1.19, 2),
        ROUND(COALESCE(NEW.sale_price, 0) - (COALESCE(NEW.sale_price, 0) / 1.19), 2),
        COALESCE(NEW.sale_price, 0),
        auth.uid()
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

    -- Cancel draft invoices (only drafts without a real invoice number)
    UPDATE public.invoices
    SET anaf_status = 'cancelled'
    WHERE sale_id = NEW.id
      AND anaf_status = 'draft';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_generate_deal_drafts ON public.sales;
CREATE TRIGGER trg_auto_generate_deal_drafts
  AFTER UPDATE OF status ON public.sales
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.auto_generate_deal_drafts();

-- ============================================================
-- 4. Communication → Lead Status (move from frontend to backend)
-- ============================================================
-- When a communication log is created, advance 'nou' → 'activ'

CREATE OR REPLACE FUNCTION public.auto_advance_lead_on_communication()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only advance 'nou' → 'activ'
  UPDATE public.customers
  SET lead_status = 'activ'
  WHERE id = NEW.customer_id
    AND lead_status = 'nou';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_advance_lead_on_communication ON public.communication_logs;
CREATE TRIGGER trg_auto_advance_lead_on_communication
  AFTER INSERT ON public.communication_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.auto_advance_lead_on_communication();
