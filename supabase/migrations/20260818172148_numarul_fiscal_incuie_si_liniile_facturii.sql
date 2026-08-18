-- Numărul fiscal încuie şi LINIILE, nu doar antetul.
--
-- ## Ce se vedea
--
-- 🟥 Măsurat pe 18 aug 2026, pe factura REALĂ PKR-2026-0002 (număr fiscal
-- atribuit, 37.500 lei), cu schimbările date înapoi:
--
--     1) schimbă linia : A TRECUT
--     2) adaugă linie  : A TRECUT   <-- se putea STRECURA o linie pe un act emis
--     3) şterge linia  : A TRECUT   <-- se putea GOLI un act emis
--
-- Paza se uita DOAR la `anaf_status`. Dar numărul fiscal se dă la „Emite
-- factura", iar starea ANAF rămâne `draft` până e trimisă — între cele două
-- momente actul avea număr, putea fi tipărit şi dat clientului, şi totuşi îşi
-- putea schimba liniile în tăcere.
--
-- Comparaţie: chitanţierul are numere tipărite. Odată ce ai rupt fila şi ai
-- scris pe ea, nu mai adaugi un rând — scrii o chitanţă de corecţie. Aici se
-- putea adăuga rândul pe fila deja ruptă.
--
-- ## Regula
--
-- Un număr atribuit închide documentul. Corectura se face prin STORNARE — la
-- fel cum `emite_factura` refuză de mult să dea un al doilea număr pe acelaşi
-- act („Un număr atribuit nu se schimbă").
--
-- ## Singura excepţie, şi de ce nu e `xmin`
--
-- `create_storno_invoice` scrie factura de storno CU numărul ei fiscal, şi abia
-- apoi îi copiază liniile (negate). O pază care se uită doar la număr i-ar
-- bloca propriile linii, chiar la naştere.
--
-- Prima încercare a fost `xmin = pg_current_xact_id()::xid` — „rândul a fost
-- scris de MINE, acum?". Merge pe o tranzacţie simplă, dar controlul negativ a
-- prins-o: un bloc `BEGIN … EXCEPTION` deschide o SUBtranzacţie, cu alt număr,
-- iar `pg_current_xact_id()` întoarce numărul de sus. Rândul scris în
-- subtranzacţie nu se mai potrivea, şi stornarea a picat cu
-- `42501 Factura PKR-2026-0003 are deja număr fiscal`.
--
-- Deci semnul e explicit şi îngust: poartă ID-ul ACELEI facturi (nu un „da"
-- general), e local tranzacţiei (`set_config(..., true)`), şi se stinge imediat
-- după ce liniile sunt scrise.

CREATE OR REPLACE FUNCTION public._invoice_lines_block_after_send()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_invoice_id uuid := COALESCE(NEW.invoice_id, OLD.invoice_id);
  f RECORD;
BEGIN
  SELECT i.anaf_status, i.invoice_number
    INTO f
    FROM public.invoices i
   WHERE i.id = v_invoice_id;

  IF NOT FOUND THEN
    RETURN COALESCE(NEW, OLD);  -- factura se creează chiar acum
  END IF;

  IF f.anaf_status NOT IN ('draft', 'xml_generated') THEN
    RAISE EXCEPTION
      'Factura % a fost deja trimisă la ANAF (status: %). Liniile nu se mai pot modifica — corectura se face prin stornare.',
      COALESCE(f.invoice_number, v_invoice_id::text), f.anaf_status
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF f.invoice_number IS NOT NULL
     AND f.invoice_number <> ''
     AND f.invoice_number !~ '^(DRAFT|TEST-LIVE)-'
     AND COALESCE(current_setting('app.factura_in_creare', true), '') <> v_invoice_id::text THEN
    RAISE EXCEPTION
      'Factura % are deja număr fiscal. Liniile unui act emis nu se mai modifică — corectura se face prin stornare.',
      f.invoice_number
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$function$;
CREATE OR REPLACE FUNCTION public.create_storno_invoice(p_original_invoice_id uuid, p_issue_date date, p_storno_reason text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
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

  v_invoice_number := v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' ||
                      public.numar_cu_zerouri(v_next_number, 4);

  INSERT INTO public.invoices (
    dealership_id, sale_id, customer_id,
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
    v_original.dealership_id, v_original.sale_id, v_original.customer_id,
    v_invoice_number, 'storno', p_issue_date, NULL, v_original.currency,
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

  -- Actul de storno se naşte CU număr fiscal, iar liniile lui fac parte din
  -- naştere. Paza `_invoice_lines_block_after_send` refuză liniile pe orice
  -- factură care are deja număr — s-a măsurat că altfel se putea STRECURA o
  -- linie pe un act deja dat clientului.
  --
  -- Semnul de mai jos e singura excepţie, şi e îngustă: poartă ID-ul ACESTEI
  -- facturi (nu un „da" general), e local tranzacţiei, şi se stinge imediat după
  -- ce liniile sunt scrise.
  PERFORM set_config('app.factura_in_creare', v_new_invoice_id::text, true);

  INSERT INTO public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code, unit_price,
    discount_amount, line_total, vat_rate, vat_amount, vin
  )
  SELECT v_new_invoice_id, line_no, description, -quantity, unit_code, unit_price,
    -COALESCE(discount_amount, 0), -line_total, vat_rate, -vat_amount, vin
  FROM public.invoice_lines WHERE invoice_id = p_original_invoice_id ORDER BY line_no;

  PERFORM set_config('app.factura_in_creare', '', true);

  RETURN v_new_invoice_id;
END;
$function$;
