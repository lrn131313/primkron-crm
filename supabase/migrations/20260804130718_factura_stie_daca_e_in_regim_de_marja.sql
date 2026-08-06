-- Factura își ține minte sub ce regim de TVA a fost emisă.
--
-- ## De ce o coloană și nu o citire din mașină
--
-- Bifa `cars.tva_la_marja` se poate schimba: dealerul o corectează pe fișa
-- mașinii peste o lună. Regimul unei facturi EMISE nu se schimbă niciodată —
-- e o afirmație făcută statului la o dată anume. Citită din mașină, factura ar
-- răspunde altceva peste un an, iar XML-ul retrimis n-ar mai semăna cu cel
-- trimis. Aceeași logică ca la `exchange_rate_used`.
--
-- ## Ce înseamnă pe hârtie (art. 312)
--
-- La o mașină cumpărată de la o persoană fizică, dealerul n-a dedus niciun TVA
-- la cumpărare, deci statul îi cere taxă doar pe cât a CÂȘTIGAT, nu pe cât a
-- încasat. La 100.000 lei cumpărare / 120.000 vânzare: 3.471 lei în loc de
-- 20.826 — de șase ori mai puțin.
--
-- Pe factura clientului **nu se scrie TVA separat** (alin. 12) și **trebuie să
-- apară mențiunea** „regimul marjei – bunuri second-hand". De aceea documentul
-- iese cu `vat_total = 0` și cu mențiunea în `notes`: taxa există, dar e a
-- dealerului față de stat, nu o linie pe factura cumpărătorului.

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS regim_marja boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.invoices.regim_marja IS
  'Factura e emisă sub regimul special al marjei (art. 312 Cod fiscal): TVA-ul nu se înscrie separat, iar documentul poartă mențiunea obligatorie. Îngheţat pe factură, nu recitit din `cars.tva_la_marja` — regimul unui act emis nu se schimbă.';

-- Nu se mai schimbă după emitere, ca și cursul și moneda.
CREATE OR REPLACE FUNCTION public.prevent_invoice_fx_overwrite()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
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

  IF OLD.regim_marja IS DISTINCT FROM NEW.regim_marja THEN
    RAISE EXCEPTION
      'Regimul de TVA al facturii % este îngheţat la emitere și nu se mai schimbă. Corectarea se face prin storno.',
      OLD.invoice_number
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

-- Storno-ul moștenește regimul originalei: anulează același fapt fiscal.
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

  SELECT * INTO v_original FROM public.invoices
   WHERE id = p_original_invoice_id AND dealership_id = v_dealership_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Factura nu a fost găsită'; END IF;
  IF v_original.invoice_type = 'storno' THEN
    RAISE EXCEPTION 'Nu se poate storna o factură storno';
  END IF;
  IF v_original.anaf_status != 'accepted' THEN
    RAISE EXCEPTION 'Doar facturile acceptate de ANAF pot fi stornate';
  END IF;
  IF EXISTS (SELECT 1 FROM public.invoices
     WHERE original_invoice_id = p_original_invoice_id AND invoice_type = 'storno') THEN
    RAISE EXCEPTION 'Această factură a fost deja stornată';
  END IF;
  IF p_issue_date < v_original.issue_date THEN
    RAISE EXCEPTION 'Data stornării nu poate fi înainte de data facturii originale';
  END IF;
  IF p_issue_date > CURRENT_DATE THEN
    RAISE EXCEPTION 'Data stornării nu poate fi în viitor';
  END IF;

  IF v_original.series_id IS NOT NULL THEN
    UPDATE public.invoice_series SET current_number = current_number + 1, updated_at = now()
     WHERE id = v_original.series_id AND is_active = true
    RETURNING id, prefix, current_number INTO v_series_id, v_prefix, v_next_number;
  END IF;

  IF v_series_id IS NULL THEN
    SELECT id INTO v_series_id FROM public.invoice_series
     WHERE dealership_id = v_dealership_id AND is_active = true
     ORDER BY created_at ASC LIMIT 1 FOR UPDATE;
    IF v_series_id IS NULL THEN
      RAISE EXCEPTION 'Nu există nicio serie activă de facturi pentru acest dealership';
    END IF;
    UPDATE public.invoice_series SET current_number = current_number + 1, updated_at = now()
     WHERE id = v_series_id RETURNING prefix, current_number INTO v_prefix, v_next_number;
  END IF;

  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');

  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id, branch_id,
    invoice_number, invoice_type, issue_date, due_date, currency,
    exchange_rate_used, regim_marja,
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
    -- Cursul ȘI regimul ORIGINALEI: storno-ul anulează același fapt fiscal.
    v_original.exchange_rate_used, v_original.regim_marja,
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
  SELECT v_new_invoice_id, line_no, description, -quantity, unit_code, unit_price,
    -COALESCE(discount_amount, 0), -line_total, vat_rate, -vat_amount, vin
  FROM public.invoice_lines WHERE invoice_id = p_original_invoice_id ORDER BY line_no;

  RETURN v_new_invoice_id;
END;
$$;
