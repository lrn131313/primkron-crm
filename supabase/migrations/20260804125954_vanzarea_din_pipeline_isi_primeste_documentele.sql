-- O vânzare venită din Pipeline primește aceleași documente ca una făcută de
-- mână în modulul Vânzări.
--
-- ## Ce se vedea
--
-- Muți dealul pe „Câștigat" în Pipeline. Vânzarea apare în Vânzări — corect,
-- trigger-ul `trg_pipeline_won_to_sale` o creează. Dar fila „Documente" e goală:
-- niciun contract, nicio proformă. Vânzarea făcută direct în modulul Vânzări le
-- primește pe amândouă.
--
-- Măsurat: toate cele 6 vânzări cu `pipeline_deal_id` au ZERO contracte, în timp
-- ce vânzările create direct au 8, 4, 1, 1.
--
-- ## De ce
--
-- `trg_auto_generate_deal_drafts` asculta doar `AFTER UPDATE OF status`. Iar
-- `sales.status` are implicitul `'castigat'`, deci vânzarea venită din Pipeline
-- se NAȘTE deja câștigată. Nimic nu se schimbă după, deci trigger-ul nu se
-- trezește niciodată.
--
-- Comparație: alarma era pusă pe „ușa se deschide", dar omul intrase deja pe
-- fereastră și stătea în cameră. Nimic nu se mișcă, deci nimic nu sună.
--
-- ## Ce se schimbă
--
-- Aceeași funcție ascultă acum și la INSERT. Condițiile care se uitau la starea
-- VECHE se ocolesc când nu există una — la naștere, „de unde vine" n-are sens,
-- contează doar unde e.
--
-- Protecția împotriva dublurilor rămâne cea dinainte și e cea care contează:
-- înainte de fiecare document se verifică dacă nu cumva există deja
-- (`IF NOT EXISTS … invoice_type = …`, `IF NEW.contract_id IS NULL`). Deci o
-- vânzare care intră pe INSERT ca „castigat" și e mutată apoi pe „livrat" tot
-- primește un singur set.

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
  v_actor UUID;
  v_cota NUMERIC := public.cota_tva_standard();
  v_total NUMERIC;
  v_baza NUMERIC;
  v_tva NUMERIC;
  v_invoice_id UUID;
  v_descriere TEXT;
  v_vin TEXT;
  -- La INSERT nu există stare veche. `TRUE` înseamnă „poarta e liberă": la
  -- naștere contează doar unde ESTE vânzarea, nu de unde vine.
  v_e_nou BOOLEAN := (TG_OP = 'INSERT');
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
     AND (v_e_nou OR OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat'))
  THEN
    IF NEW.contract_id IS NULL AND NEW.car_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.contracts
          WHERE car_id = NEW.car_id
            AND document_type = 'cvc_cadru'
            AND deleted_at IS NULL
       )
    THEN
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
     AND (v_e_nou OR OLD.status NOT IN ('livrat', 'delivered'))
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
  -- Doar la UPDATE: o vânzare nu se naște pierdută.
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

-- Trigger-ul de INSERT e separat, ca cel de UPDATE să-și păstreze clauza `WHEN`
-- (se trezește doar când starea chiar se schimbă). La INSERT nu există „doar
-- când se schimbă", deci nu are ce condiție să poarte.
DROP TRIGGER IF EXISTS trg_auto_generate_deal_drafts_insert ON public.sales;
CREATE TRIGGER trg_auto_generate_deal_drafts_insert
  AFTER INSERT ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public.auto_generate_deal_drafts();
