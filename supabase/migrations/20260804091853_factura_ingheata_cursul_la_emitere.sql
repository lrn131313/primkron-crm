-- Cursul unei facturi se îngheață la EMITERE, nu se recitește la fiecare afișare.
--
-- Pe toate cele 20 de facturi din bază rubrica de curs era goală. Patru erau în
-- euro — adică documente pe care ANAF le respinge fără să se uite la ele
-- (BR-RO-030: taxa se raportează și în lei) și pe care „Total facturat" le sărea
-- complet. Restul se afișau convertite cu cursul de AZI, deci aceeași factură
-- arăta alt total în fiecare dimineață.
--
-- Cursul corect e cel din ziua în care documentul devine fiscal: art. 290
-- alin. (2) leagă cursul de data exigibilității taxei, iar pentru o livrare aia
-- e data facturii. Momentul în care ciorna devine act e atribuirea numărului din
-- serie — deci aici se îngheață.

-- ── 1. Invariantul, ca regulă de rând ─────────────────────────────────────────
--
-- O ciornă N-ARE nevoie de curs (nu e document fiscal, se poate șterge). O
-- factură EMISĂ în valută nu are voie să existe fără el. `NOT VALID` fiindcă
-- cele 4 facturi vechi în euro rămân cum sunt: regula e pentru intrările noi.
ALTER TABLE public.invoices
  DROP CONSTRAINT IF EXISTS invoices_emisa_in_valuta_are_curs;
ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_emisa_in_valuta_are_curs
  CHECK (
    currency = 'RON'
    OR invoice_number IS NULL
    OR invoice_number = ''
    OR invoice_number ~ '^(DRAFT|TEST-LIVE)-'
    OR (exchange_rate_used IS NOT NULL AND exchange_rate_used > 0)
  ) NOT VALID;

-- ── 2. Odată îngheţat, nu se mai dezgheață ───────────────────────────────────
--
-- Fără asta, invariantul de mai sus se ocolește printr-un UPDATE oarecare:
-- constrângerea cere să EXISTE un curs, nu ca el să rămână acela. Un document
-- fiscal trebuie să poată fi refăcut peste ani cu aceleași cifre.
CREATE OR REPLACE FUNCTION public.prevent_invoice_fx_overwrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  -- Se uită la starea VECHE: în chiar UPDATE-ul care emite factura, numărul
  -- vechi e încă `DRAFT-…`, deci scrierea inițială a cursului trece.
  IF OLD.invoice_number IS NULL
     OR OLD.invoice_number = ''
     OR OLD.invoice_number ~ '^(DRAFT|TEST-LIVE)-' THEN
    RETURN NEW;
  END IF;

  IF OLD.exchange_rate_used IS DISTINCT FROM NEW.exchange_rate_used THEN
    RAISE EXCEPTION
      'Cursul facturii % este îngheţat la emitere (% lei/€) și nu se mai schimbă. Corectarea unui document fiscal se face prin storno.',
      OLD.invoice_number, OLD.exchange_rate_used
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.currency IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION
      'Moneda facturii % este îngheţată la emitere (%) și nu se mai schimbă.',
      OLD.invoice_number, OLD.currency
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS invoices_fx_immutable ON public.invoices;
CREATE TRIGGER invoices_fx_immutable
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.prevent_invoice_fx_overwrite();

-- ── 3. Emiterea primește cursul și îl îngheață în aceeași tranzacție ─────────
--
-- Postgres n-are flux de curs valutar; cursul BNR al zilei facturii vine de la
-- client (`useBnrRateLaData(issue_date)`), dar VALIDAREA stă aici, unde nu poate
-- fi ocolită de un alt apelant.
--
-- Vechea semnătură cu 2 argumente se ȘTERGE, altfel apelul cu 2 argumente
-- rămâne ambiguu între ea și cea nouă cu implicit.
DROP FUNCTION IF EXISTS public.emite_factura(uuid, uuid);

CREATE OR REPLACE FUNCTION public.emite_factura(
  p_invoice_id uuid,
  p_series_id uuid DEFAULT NULL::uuid,
  p_exchange_rate numeric DEFAULT NULL::numeric
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
SET "TimeZone" TO 'Europe/Bucharest'
AS $$
DECLARE
  v_dealership_id UUID;
  v_factura       RECORD;
  v_serie_id      UUID;
  v_serii_active  INTEGER;
  v_numar         TEXT;
  v_curs          NUMERIC;
BEGIN
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu aparține niciunui dealership.' USING ERRCODE = '42501';
  END IF;

  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan' USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;

  SELECT * INTO v_factura
    FROM public.invoices
   WHERE id = p_invoice_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura nu a fost găsită.' USING ERRCODE = 'no_data_found';
  END IF;

  -- Proforma nu e document fiscal: nu primeşte număr din seria fiscală şi nu
  -- consumă unul. Aceeaşi regulă ca în `lib/invoices/tipDocument`.
  IF v_factura.invoice_type = 'proforma' THEN
    RAISE EXCEPTION 'Proforma nu este document fiscal și nu primește număr din seria de facturi.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Deja emisă. Nu e o eroare de utilizat greşit — e protecţia care împiedică
  -- arderea unui al doilea număr pe acelaşi document, la un dublu-clic.
  IF v_factura.invoice_number IS NOT NULL
     AND v_factura.invoice_number <> ''
     AND v_factura.invoice_number !~ '^(DRAFT|TEST-LIVE)-' THEN
    RAISE EXCEPTION 'Factura are deja numărul %. Un număr atribuit nu se schimbă.',
      v_factura.invoice_number
      USING ERRCODE = 'check_violation';
  END IF;

  -- ── Cursul ────────────────────────────────────────────────────────────────
  -- O factură în lei n-are ce converti. Una în valută nu poate deveni act fără
  -- curs: taxa ei trebuie raportată la ANAF și în lei (BR-RO-030), iar un curs
  -- inventat arată exact ca unul bun pe un document care pleacă la stat.
  IF v_factura.currency <> 'RON' THEN
    v_curs := COALESCE(v_factura.exchange_rate_used, p_exchange_rate);
    IF v_curs IS NULL OR v_curs <= 0 THEN
      RAISE EXCEPTION
        'Factura este în % și nu se poate emite fără cursul BNR din data facturii (%). Cursul se îngheață pe document și nu se mai schimbă.',
        v_factura.currency, COALESCE(v_factura.issue_date, CURRENT_DATE)
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    -- Un curs trimis pe o factură în lei se ignoră, nu se scrie: ar fi o cifră
    -- fără înțeles, pe care un raport ulterior ar putea s-o folosească.
    v_curs := v_factura.exchange_rate_used;
  END IF;

  -- Alegerea seriei. Explicit dacă a fost dată; altfel singura activă.
  IF p_series_id IS NOT NULL THEN
    SELECT id INTO v_serie_id
      FROM public.invoice_series
     WHERE id = p_series_id AND dealership_id = v_dealership_id AND is_active = true;
    IF v_serie_id IS NULL THEN
      RAISE EXCEPTION 'Seria aleasă nu există, nu e activă sau aparține altui dealership.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT count(*) INTO v_serii_active
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true;

    IF v_serii_active = 0 THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi. Adaugă una în Setări → Documente → Serii Facturi Fiscale.'
        USING ERRCODE = 'no_data_found';
    ELSIF v_serii_active > 1 THEN
      RAISE EXCEPTION 'Există % serii active. Alege seria cu care emiți factura.', v_serii_active
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT id INTO v_serie_id
      FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true;
  END IF;

  v_numar := public._atribuie_numar_din_serie(
    v_serie_id,
    COALESCE(v_factura.issue_date, CURRENT_DATE)
  );

  UPDATE public.invoices
     SET invoice_number      = v_numar,
         series_id           = v_serie_id,
         exchange_rate_used  = v_curs,
         updated_at          = now()
   WHERE id = p_invoice_id;

  RETURN v_numar;
END;
$$;

REVOKE ALL ON FUNCTION public.emite_factura(uuid, uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.emite_factura(uuid, uuid, numeric) TO authenticated, service_role;

-- ── 4. Storno-ul moștenește cursul originalei ────────────────────────────────
--
-- Anulează ACELAȘI fapt, deci se socotește la același curs. Cu cursul zilei
-- stornării, anularea nu iese exact la zero și rămâne o coadă de TVA pe care
-- n-o explică nimeni. (Regula e aceeași și la stornarea unei facturi de avans în
-- valută: se folosește cursul istoric al facturii stornate.)
CREATE OR REPLACE FUNCTION public.create_storno_invoice(
  p_original_invoice_id uuid,
  p_issue_date date,
  p_storno_reason text,
  p_notes text DEFAULT NULL::text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET "TimeZone" TO 'Europe/Bucharest'
AS $$
DECLARE
  v_original RECORD;
  v_dealership_id UUID;
  v_series_id UUID;
  v_prefix TEXT;
  v_next_number INTEGER;
  v_invoice_number TEXT;
  v_new_invoice_id UUID;
BEGIN
  v_dealership_id := public.get_user_dealership_id(auth.uid());
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User is not associated with any dealership';
  END IF;
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.invoices')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.invoices';
  END IF;

  IF trim(COALESCE(p_storno_reason, '')) = '' THEN
    RAISE EXCEPTION 'Motivul stornării este obligatoriu';
  END IF;

  SELECT *
    INTO v_original
    FROM public.invoices
   WHERE id = p_original_invoice_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Factura nu a fost găsită';
  END IF;

  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Nu se poate storna o factură storno';
  END IF;

  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Doar facturile acceptate de ANAF pot fi stornate';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.invoices
     WHERE original_invoice_id = p_original_invoice_id
       AND invoice_type = 'storno'
  ) THEN
    RAISE EXCEPTION 'Această factură a fost deja stornată';
  END IF;

  IF p_issue_date < v_original.issue_date THEN
    RAISE EXCEPTION 'Data stornării nu poate fi înainte de data facturii originale';
  END IF;

  IF p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data stornării nu poate fi în viitor';
  END IF;

  IF v_original.series_id IS NOT NULL THEN
    UPDATE public.invoice_series
       SET current_number = current_number + 1,
           updated_at = now()
     WHERE id = v_original.series_id
       AND is_active = true
    RETURNING id, prefix, current_number
    INTO v_series_id, v_prefix, v_next_number;
  END IF;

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

  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');

  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id, branch_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    exchange_rate_used,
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
    -- Cursul ORIGINALEI, nu cel de azi.
    v_original.exchange_rate_used,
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
$$;
