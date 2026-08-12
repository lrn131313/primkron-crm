-- Numerele de document nu se mai TAIE la lățimea de umplere.
--
-- 🟥 Ce se vedea: factura numărul 10.000 se tipărea „PKR-2026-1000" — exact
-- același număr cu factura 1.000. Măsurat pe 12 aug 2026 cu un control negativ
-- (contorul dus înadins la 999, 9.999 și 99.999, într-o tranzacție dată înapoi):
-- toate trei au ieșit „PKR-2026-1000".
--
-- De ce: `lpad` din Postgres nu doar completează cu zerouri, ci și RETEAZĂ dacă
-- textul e mai lung decât lățimea cerută. `lpad('10000', 4, '0')` = `'1000'`.
-- Nu e o ciudățenie a noastră, e purtarea documentată a funcției. Comparație: e
-- ca un sertar de patru cifre — al cincilea caracter nu încape, așa că se taie.
--
-- Urmarea pentru dealer, două feluri de rău:
--   1. În ACELAȘI an, numărul retezat se lovește de indexul unic
--      (`uq_invoices_numar_pe_dealer`, `idx_contracts_number`,
--      `service_orders_dealership_id_order_number_key`). Emiterea crapă, iar
--      numărătoarea se calculează la fel data viitoare ⇒ **blocaj permanent**:
--      dealerul nu mai poate emite NICIUN document de tipul ăla.
--   2. Peste ani (contorul seriei de facturi NU se resetează), numărul retezat
--      nu se mai lovește de nimic, fiindcă anul din denumire diferă. Atunci
--      șirul merge ÎNAPOI: …9998, 9999, 1000. Codul fiscal art. 319 alin. (16)
--      cere numerotare secvențială continuă — un șir care sare înapoi e o
--      factură neconformă, tăcută.
--
-- Reparația: o singură funcție care spune ce înseamnă „umple cu zerouri", iar
-- cele cinci locuri o cheamă. Sub lățime, ieșirea e IDENTICĂ cu cea de azi —
-- niciun număr existent nu se schimbă. Peste lățime, numărul se scrie întreg.

create or replace function public.numar_cu_zerouri(p_numar bigint, p_latime integer)
returns text
language sql
immutable
strict
set search_path to ''
as $$
  -- `greatest` e tot: nu lăsăm niciodată lățimea sub lungimea numărului, deci
  -- `lpad` nu mai are ce reteza. Umple, nu taie.
  select lpad(p_numar::text, greatest(p_latime, length(p_numar::text)), '0');
$$;

comment on function public.numar_cu_zerouri(bigint, integer) is
  'Umple un număr cu zerouri până la lățimea cerută, FĂRĂ să-l reteze când îl '
  'depășește. Singurul loc din bază unde se scrie regula asta — `lpad` direct '
  'pe un număr de document e o greșeală (taie la a 10.000-a bucată).';


-- ── 1. Numărul de factură din serie ─────────────────────────────────────────
create or replace function public._atribuie_numar_din_serie(p_series_id uuid, p_issue_date date)
returns text
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_prefix TEXT;
  v_numar  INTEGER;
BEGIN
  -- `UPDATE … RETURNING` blochează rândul şi incrementează într-un singur pas:
  -- două emiteri simultane nu pot primi acelaşi număr.
  UPDATE public.invoice_series
     SET current_number = current_number + 1,
         updated_at = now()
   WHERE id = p_series_id
     AND is_active = true
  RETURNING prefix, current_number
    INTO v_prefix, v_numar;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Seria de facturi nu există sau este dezactivată.'
      USING ERRCODE = 'no_data_found';
  END IF;

  RETURN v_prefix || '-' || EXTRACT(YEAR FROM p_issue_date)::TEXT || '-' ||
         public.numar_cu_zerouri(v_numar, 4);
END;
$function$;


-- ── 2. Numărul facturii storno ──────────────────────────────────────────────
create or replace function public.create_storno_invoice(
  p_original_invoice_id uuid, p_issue_date date, p_storno_reason text, p_notes text default null::text
)
returns uuid
language plpgsql
security definer
set search_path to 'public'
set "TimeZone" to 'Europe/Bucharest'
as $function$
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
$function$;


-- ── 3. Numărul de contract / anexă ──────────────────────────────────────────
create or replace function public.generate_contract_number()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_max_seq INTEGER;
BEGIN
  -- Ora României, nu UTC: altfel primele două ore ale Anului Nou primesc anul
  -- trecut. Vezi comentariul migrației.
  v_year := EXTRACT(YEAR FROM (now() AT TIME ZONE 'Europe/Bucharest'))::TEXT;

  -- Anexa se numeşte după contractul ei (owner, întrebarea 13, 9 aug 2026).
  IF NEW.document_type IN ('anexa_spec', 'gdpr', 'pvr') THEN
    NEW.contract_number := public._numar_de_anexa(
      NEW.dealership_id, NEW.parent_contract_id, NEW.document_type, NULL
    );
    IF NEW.contract_number IS NOT NULL THEN
      RETURN NEW;
    END IF;
    -- Fără părinte nu se poate deduce nimic. Se cade pe numerotarea obişnuită,
    -- ca rândul să ajungă întreg la `contracts_anexa_cere_parinte`, care îl
    -- respinge cu mesajul potrivit. Un RAISE aici ar spune „numerotare”, când
    -- problema e legătura.
  END IF;

  v_prefix := CASE NEW.document_type
    WHEN 'cvcs' THEN 'CVC'
    WHEN 'test_drive' THEN 'TD'
    WHEN 'cvc_cadru' THEN 'CC'
    WHEN 'oferta' THEN 'OFR'
    WHEN 'anexa_spec' THEN 'ANX'
    WHEN 'ditl_inreg' THEN 'DIN'
    WHEN 'ditl_scot' THEN 'DSC'
    WHEN 'atestare' THEN 'ATF'
    WHEN 'pvr' THEN 'PVR'
    WHEN 'gdpr' THEN 'GDPR'
    WHEN 'cvc_national' THEN 'CVCN'
    ELSE 'DOC'
  END;

  -- Lacătul ține două inserări simultane să nu primească același număr.
  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.dealership_id::TEXT || NEW.document_type || v_year)
  );

  -- Cel mai mare număr existent pentru ACEST dealer, ACEST tip, ANUL ăsta.
  -- Regexul acceptă orice lățime, ca numerele vechi de șase cifre și cele noi
  -- de patru să fie citite la fel.
  SELECT COALESCE(MAX(
    CASE
      WHEN contract_number ~ ('^' || v_prefix || '-' || v_year || '-[0-9]+$')
      THEN CAST(SUBSTRING(contract_number FROM '[0-9]+$') AS INTEGER)
      ELSE 0
    END
  ), 0) INTO v_max_seq
  FROM public.contracts
  WHERE dealership_id = NEW.dealership_id
    AND document_type = NEW.document_type;

  NEW.contract_number := v_prefix || '-' || v_year || '-' ||
                         public.numar_cu_zerouri(v_max_seq + 1, 4);

  RETURN NEW;
END;
$function$;


-- ── 4. Numărul comenzii de service ──────────────────────────────────────────
create or replace function public.generate_service_order_number()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
DECLARE
  current_year TEXT;
  next_seq INTEGER;
BEGIN
  current_year := to_char(now(), 'YYYY');

  PERFORM pg_advisory_xact_lock(hashtext('service_order_' || NEW.dealership_id::text));

  SELECT COALESCE(MAX(
    CAST(SUBSTRING(order_number FROM 'SR-' || current_year || '-(\d+)') AS INTEGER)
  ), 0) + 1
  INTO next_seq
  FROM public.service_orders
  WHERE dealership_id = NEW.dealership_id
    AND order_number LIKE 'SR-' || current_year || '-%';

  NEW.order_number := 'SR-' || current_year || '-' || public.numar_cu_zerouri(next_seq, 4);
  RETURN NEW;
END;
$function$;


-- ── 5. Numărul de stoc al mașinii ───────────────────────────────────────────
create or replace function public.next_stock_number(p_dealership_id uuid)
returns text
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_prefix text;
  v_number int;
  v_padding int;
BEGIN
  -- Apelantul trebuie să fie din dealershipul cerut.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership';
  END IF;

  -- Un singur pas: blochează rândul, crește numărul, îl întoarce pe cel vechi.
  UPDATE public.document_series
     SET next_number = next_number + 1,
         updated_at = now()
   WHERE dealership_id = p_dealership_id
     AND document_type = 'stock_number'
  RETURNING prefix, next_number - 1, padding
    INTO v_prefix, v_number, v_padding;

  IF NOT FOUND THEN
    -- Seria lipsește (dealer făcut înainte de reparație). Se CREEAZĂ, nu se
    -- întoarce o valoare de rezervă: vechiul `RETURN 'STK00001'` dădea același
    -- număr la fiecare mașină, fără ca cineva să se plângă.
    INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
    VALUES (
      p_dealership_id,
      'stock_number',
      'STK',
      COALESCE(
        (SELECT MAX(CAST(SUBSTRING(c.stock_number FROM '^STK([0-9]+)$') AS INTEGER))
           FROM public.cars c
          WHERE c.dealership_id = p_dealership_id
            AND c.stock_number ~ '^STK[0-9]+$'),
        0
      ) + 2,
      5
    )
    RETURNING prefix, next_number - 1, padding
      INTO v_prefix, v_number, v_padding;
  END IF;

  RETURN v_prefix || public.numar_cu_zerouri(v_number, v_padding);
END;
$function$;
