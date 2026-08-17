-- Declanşatorul foloseşte ACEEAŞI funcţie ca ecranul, şi scrie U.M. pentru om.
--
-- Două schimbări, amândouă măsurate pe 18 aug 2026:
--
-- 1. **Descrierea.** Aceeaşi maşină primea două texte diferite, după uşa pe
--    care intra factura: „Volkswagen Passat 2021 (VIN: WVW…)" prin ecran,
--    „Autoturism Volkswagen Passat an 2021" prin declanşator. Comentariul din
--    cod promitea că „cele două căi trebuie să producă acelaşi document" —
--    promitea, dar nimic nu-l ţinea. Acum amândouă cheamă
--    `descrierea_masinii_pe_factura`, deci nu se mai pot despărţi.
--
-- 2. **Unitatea de măsură.** Aici scria `'H87'`. Ăla e codul ONU pentru
--    „bucată", cerut de ANAF în XML — dar în bază se ţine forma care se
--    TIPĂREŞTE, iar traducerea spre `H87` o face deja
--    `src/lib/efactura/unitatiMasura.ts` la trimitere. Măsurat: **4 linii de
--    factură din bază scriu `H87`**, adică au tipărit „H87" în coloana U.M. de
--    pe hârtia clientului, în loc de „BUC".
--
--    Rândurile vechi nu se ating — o factură emisă nu se rescrie.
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
  v_actor UUID;
  v_cota NUMERIC := public.cota_tva_standard();
  v_total NUMERIC;
  v_baza NUMERIC;
  v_tva NUMERIC;
  v_invoice_id UUID;
  v_descriere TEXT;
  v_vin TEXT;
  v_marja BOOLEAN := false;
  v_note TEXT := NULL;
  v_e_nou BOOLEAN := (TG_OP = 'INSERT');
  MENTIUNE_MARJA CONSTANT TEXT :=
    'Regim special conform art. 312 regimul marjei - bunuri second-hand';
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.dealership_id IS DISTINCT FROM OLD.dealership_id THEN
    RAISE EXCEPTION 'auto_generate_deal_drafts: dealership_id is immutable on sales (got % → %)',
      OLD.dealership_id, NEW.dealership_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_actor := COALESCE(auth.uid(), NEW.agent_id);

  -- 🟥 Descrierea NU se mai compune aici. O singură funcţie o scrie, pentru
  -- amândouă căile — vezi migrarea `descrierea_masinii_pe_factura`.
  SELECT c.vin, COALESCE(c.tva_la_marja, false)
  INTO v_vin, v_marja
  FROM public.cars c WHERE c.id = NEW.car_id;

  v_descriere := COALESCE(
    NULLIF(TRIM(public.descrierea_masinii_pe_factura(NEW.car_id)), ''),
    'Autovehicul');

  -- Suma vânzării e în EURO; factura o preia ca atare și declară `currency='EUR'`.
  v_total := ROUND(COALESCE(NEW.sale_price, 0), 2);

  IF v_marja THEN
    -- Pe factura clientului nu apare TVA. Taxa pe marjă e a dealerului față de
    -- stat și se arată pe ecranele lui, nu aici.
    v_baza := v_total;
    v_tva  := 0;
    v_cota := 0;
    v_note := MENTIUNE_MARJA;
  ELSE
    -- Baza și taxa DIN total, ca `bază + taxă = total` exact — regula BR-CO-15.
    v_baza := ROUND(v_total / (1 + v_cota / 100), 2);
    v_tva  := v_total - v_baza;
  END IF;

  -- ── Deal → castigat (won): contract draft + factură proformă ──
  IF NEW.status IN ('castigat', 'waiting_payment')
     AND (v_e_nou OR OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat'))
  THEN
    IF NEW.contract_id IS NULL AND NEW.car_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.contracts
          WHERE car_id = NEW.car_id AND document_type = 'cvc_cadru' AND deleted_at IS NULL
       )
    THEN
      INSERT INTO public.contracts (
        dealership_id, customer_id, car_id, document_type, sale_price, status, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.car_id, 'cvc_cadru',
        COALESCE(NEW.sale_price, 0), 'draft', v_actor
      )
      RETURNING id INTO v_contract_id;

      UPDATE public.sales SET contract_id = v_contract_id WHERE id = NEW.id;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.invoices WHERE sale_id = NEW.id AND invoice_type = 'proforma'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;
      SELECT company_name, cui INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        total_without_vat, vat_total, total_with_vat, created_by, regim_marja, notes
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR', v_baza, v_tva, v_total, v_actor, v_marja, v_note
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'BUC', v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → livrat/delivered: factura finală ──
  IF NEW.status IN ('livrat', 'delivered')
     AND (v_e_nou OR OLD.status NOT IN ('livrat', 'delivered'))
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.invoices WHERE sale_id = NEW.id AND invoice_type = 'standard'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;
      SELECT company_name, cui INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        total_without_vat, vat_total, total_with_vat, created_by, regim_marja, notes
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR', v_baza, v_tva, v_total, v_actor, v_marja, v_note
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'BUC', v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → pierdut/cancelled: anulează ciornele ──
  IF NOT v_e_nou
     AND NEW.status IN ('pierdut', 'cancelled')
     AND OLD.status NOT IN ('pierdut', 'cancelled')
  THEN
    IF NEW.contract_id IS NOT NULL THEN
      UPDATE public.contracts SET status = 'cancelled'
      WHERE id = NEW.contract_id AND status = 'draft';
    END IF;
    UPDATE public.invoices SET anaf_status = 'cancelled'
    WHERE sale_id = NEW.id AND anaf_status = 'draft';
  END IF;

  RETURN NEW;
END;
$function$;
