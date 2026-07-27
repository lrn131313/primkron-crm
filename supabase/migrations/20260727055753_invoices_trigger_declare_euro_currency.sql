-- ── Facturile generate automat își declară moneda ──────────────────────────
--
-- `auto_generate_deal_drafts` copia `sales.sale_price` — care e în EURO
-- („Preț Vânzare (EUR)") — direct în `invoices.total_with_vat`, lăsând
-- `invoices.currency` pe implicitul `'RON'`. Rezultat: 14 din 16 facturi
-- existente poartă sume în euro pe un document marcat lei.
--
-- Fix-ul din 2026-07-27 pe `createInvoiceDataFromSale` a acoperit DOAR dialogul
-- manual (2 facturi). Trigger-ul e calea dominantă: facturile apar singure când
-- vânzarea trece pe `castigat` / `livrat`.
--
-- Trigger-ul NU poate converti: nu există niciun tabel de cursuri în bază și
-- `sales` n-are coloană de monedă. A inventa un curs în SQL ar fi mai rău decât
-- a nu converti. Soluția corectă e să spună ADEVĂRUL despre unitate — restul
-- lanțului (KPI, XML, afișare) știe deja să lucreze per rând.

alter table public.invoices drop constraint if exists invoices_currency_check;
alter table public.invoices
  add constraint invoices_currency_check check (currency in ('RON', 'EUR'));

comment on column public.invoices.currency is
  'Moneda ÎN CARE SUNT EXPRIMATE total_without_vat / vat_total / total_with_vat / liniile. Doar RON sau EUR (CHECK). Facturile create din vânzări de trigger sunt EUR (sale_price e în euro, iar baza n-are curs); cele din dialogul manual sunt RON (convertite la creare, cu cursul înghețat în exchange_rate_used).';

create or replace function public.auto_generate_deal_drafts()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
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
        currency,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        -- sale_price e în EURO. Fără curs în bază, singurul lucru corect e să
        -- declarăm unitatea, nu s-o ghicim.
        'EUR',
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
        currency,
        total_without_vat, vat_total, total_with_vat,
        created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR',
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
