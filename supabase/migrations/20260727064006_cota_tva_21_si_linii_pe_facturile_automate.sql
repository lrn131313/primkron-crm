-- ── Cota TVA 21% într-un singur loc + facturile automate primesc linii ──────
--
-- 1. Cota era scrisă de mână `19` în trei locuri independente: `useInvoices.ts`,
--    trigger-ul de mai jos (de două ori, ca `/1.19`) și implicitul coloanei
--    `invoice_lines.vat_rate`. Cota standard e 21% din 1 august 2025
--    (Legea 141/2025). Acum există o funcție, ca să nu se mai desincronizeze.
--
-- 2. `unit_code` avea implicitul `'BUC'`, care NU e cod UN/ECE Rec 20 — regulile
--    BR-CL-20/23. Bucata se scrie `H87`.
--
-- 3. Trigger-ul insera factura FĂRĂ nicio linie: 14 din 16 facturi din bază
--    n-au niciuna. Validatorul ANAF le respinge pe BR-CO-10 (suma liniilor ≠
--    total) și pe BR-CO-15 — măsurat, nu presupus. O factură fără linii n-are
--    „cantitatea și denumirea bunurilor livrate", deci nici nu e factură.

create or replace function public.cota_tva_standard()
returns numeric
language sql
immutable
set search_path to 'public', 'pg_temp'
as $$ select 21::numeric $$;

comment on function public.cota_tva_standard() is
  'Cota standard de TVA aplicabilă facturilor emise ACUM (21%, L. 141/2025 de la 01.08.2025). Oglinda SQL a lui COTA_TVA_STANDARD din src/lib/fiscal/cotaTva.ts. Facturile vechi păstrează cota lor — cota trăiește pe LINIE, nu global.';

alter table public.invoice_lines alter column vat_rate set default 21;
alter table public.invoice_lines alter column unit_code set default 'H87';

comment on column public.invoice_lines.vat_rate is
  'Cota de TVA a liniei, în procente. Pe LINIE, nu global: aceeași bază conține legitim facturi la 19% (emise până la 31.07.2025) și la 21%. Un document fiscal nu se recalculează retroactiv.';
comment on column public.invoice_lines.unit_code is
  'Cod UN/ECE Recommendation 20 (BT-130). H87 = bucata. NU „BUC" — nu există în listă, iar ANAF respinge pe BR-CL-20/23.';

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
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.dealership_id IS DISTINCT FROM OLD.dealership_id THEN
    RAISE EXCEPTION 'auto_generate_deal_drafts: dealership_id is immutable on sales (got % → %)',
      OLD.dealership_id, NEW.dealership_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_actor := COALESCE(auth.uid(), NEW.agent_id);

  -- Suma vânzării e în EURO; factura o preia ca atare și declară `currency='EUR'`.
  -- Baza și taxa se calculează DIN total, ca `bază + taxă = total` exact —
  -- regula BR-CO-15 a ANAF verifică fix egalitatea asta.
  v_total := ROUND(COALESCE(NEW.sale_price, 0), 2);
  v_baza  := ROUND(v_total / (1 + v_cota / 100), 2);
  v_tva   := v_total - v_baza;

  SELECT
    CONCAT_WS(' ', 'Autoturism', c.make, c.model,
              CASE WHEN c.year IS NOT NULL THEN 'an ' || c.year::text END),
    c.vin
  INTO v_descriere, v_vin
  FROM public.cars c WHERE c.id = NEW.car_id;

  v_descriere := COALESCE(NULLIF(TRIM(v_descriere), 'Autoturism'), 'Autovehicul');

  -- ── Deal → castigat (won): contract draft + factură proformă ──
  IF NEW.status IN ('castigat', 'waiting_payment')
     AND OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat')
  THEN
    IF NEW.contract_id IS NULL AND NEW.car_id IS NOT NULL THEN
      INSERT INTO public.contracts (
        dealership_id, customer_id, car_id, document_type,
        sale_price, status, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.car_id, 'cvc_cadru',
        COALESCE(NEW.sale_price, 0), 'draft', v_actor
      )
      RETURNING id INTO v_contract_id;

      UPDATE public.sales SET contract_id = v_contract_id WHERE id = NEW.id;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.invoices
      WHERE sale_id = NEW.id AND invoice_type = 'proforma'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;

      SELECT company_name, cui INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        total_without_vat, vat_total, total_with_vat, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR', v_baza, v_tva, v_total, v_actor
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'H87',
        v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → livrat/delivered: factura finală ──
  IF NEW.status IN ('livrat', 'delivered')
     AND OLD.status NOT IN ('livrat', 'delivered')
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.invoices
      WHERE sale_id = NEW.id AND invoice_type = 'standard'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;

      SELECT company_name, cui INTO v_dealer_name, v_dealer_cui
      FROM public.dealerships WHERE id = NEW.dealership_id;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        total_without_vat, vat_total, total_with_vat, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR', v_baza, v_tva, v_total, v_actor
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'H87',
        v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → pierdut/cancelled: anulează ciornele ──
  IF NEW.status IN ('pierdut', 'cancelled')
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
