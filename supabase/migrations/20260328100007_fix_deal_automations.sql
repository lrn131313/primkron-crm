-- ============================================================
-- Repair: deal_automations (20260328100006) — critical bug fixes
-- ============================================================
-- 1. Add 'cancelled' to invoices anaf_status CHECK constraint
-- 2. Fix auto_generate_deal_drafts: provide invoice_number for drafts
-- 3. Fix get_delivered_deals_count: SECURITY INVOKER instead of DEFINER
-- 4. Fix car release NOT EXISTS to only check car-locking statuses
-- 5. Fix lead status TOCTOU race: conditional UPDATE with WHERE
-- 6. Fix customer_documents UPDATE policy: add WITH CHECK

-- ============================================================
-- 1. Add 'cancelled' to invoices anaf_status CHECK
-- ============================================================
ALTER TABLE public.invoices
  DROP CONSTRAINT IF EXISTS invoices_anaf_status_check;

ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_anaf_status_check
  CHECK (anaf_status IN ('draft', 'xml_generated', 'sent', 'accepted', 'rejected', 'error', 'cancelled'));

-- ============================================================
-- 2 + 3. Fix auto_generate_deal_drafts (invoice_number) +
--         Fix get_delivered_deals_count (SECURITY INVOKER)
-- ============================================================

-- Fix helper: SECURITY INVOKER + dealership check
CREATE OR REPLACE FUNCTION public.get_delivered_deals_count(p_customer_id UUID)
RETURNS INTEGER AS $$
  SELECT COUNT(*)::INTEGER
  FROM public.sales
  WHERE customer_id = p_customer_id
    AND status IN ('delivered', 'livrat');
$$ LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public;

-- Fix auto_generate_deal_drafts: add invoice_number = 'DRAFT-...'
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

    -- Cancel draft invoices (only drafts)
    UPDATE public.invoices
    SET anaf_status = 'cancelled'
    WHERE sale_id = NEW.id
      AND anaf_status = 'draft';
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 4. Fix car status: NOT EXISTS only checks car-locking statuses
-- ============================================================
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

  -- Deal → pierdut/cancelled: Car → available (only if no other deal LOCKS the car)
  -- Car-locking statuses: castigat, waiting_payment, preparation, documents, ready, pregatire_livrare
  IF NEW.status IN ('pierdut', 'cancelled')
     AND OLD.status NOT IN ('pierdut', 'cancelled')
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.sales
      WHERE car_id = NEW.car_id
        AND id != NEW.id
        AND status IN ('castigat', 'waiting_payment', 'preparation',
                       'documents', 'ready', 'pregatire_livrare')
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
        AND status IN ('castigat', 'waiting_payment', 'preparation',
                       'documents', 'ready', 'pregatire_livrare')
    ) THEN
      UPDATE public.cars
      SET status = 'available'
      WHERE id = NEW.car_id AND status = 'reserved';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 5. Fix lead status TOCTOU race: conditional UPDATE with WHERE
-- ============================================================
CREATE OR REPLACE FUNCTION public.auto_advance_lead_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Rule: Deal created → lead becomes 'activ' (only if currently 'nou')
  -- Uses conditional UPDATE (no SELECT first) to avoid TOCTOU race
  IF TG_OP = 'INSERT' THEN
    UPDATE public.customers
    SET lead_status = 'activ'
    WHERE id = NEW.customer_id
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
      AND lead_status IN ('nou', 'activ', 'de_recontactat');
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================
-- 6. Fix customer_documents UPDATE policy: add WITH CHECK
-- ============================================================
DROP POLICY IF EXISTS "Users can update own dealership customer documents" ON customer_documents;
CREATE POLICY "Users can update own dealership customer documents"
  ON customer_documents FOR UPDATE
  USING (dealership_id = get_user_dealership_id(auth.uid()))
  WITH CHECK (dealership_id = get_user_dealership_id(auth.uid()));
