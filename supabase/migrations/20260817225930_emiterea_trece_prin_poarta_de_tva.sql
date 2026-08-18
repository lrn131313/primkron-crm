CREATE OR REPLACE FUNCTION public.emite_factura(p_invoice_id uuid, p_series_id uuid DEFAULT NULL::uuid, p_exchange_rate numeric DEFAULT NULL::numeric)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_factura       RECORD;
  v_serie_id      UUID;
  v_serii_active  INTEGER;
  v_numar         TEXT;
  v_curs          NUMERIC;
  v_avansuri_nestornate TEXT;
  v_lipseste      TEXT;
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

  -- ── Regimul de TVA se ALEGE, nu se ghicește (owner, 18 aug 2026) ──────────
  -- Aceeaşi funcţie o cheamă şi ecranul, ca butonul să explice ÎNAINTE de
  -- apăsare. Paza stă totuşi aici: un avertisment pe ecran se ocoleşte
  -- reîncărcând pagina, iar dincolo de butonul ăsta se taie un număr fiscal
  -- REAL, care nu se mai dă înapoi.
  v_lipseste := public.ce_lipseste_ca_sa_emiti_factura(p_invoice_id);
  IF v_lipseste IS NOT NULL THEN
    RAISE EXCEPTION '%', v_lipseste USING ERRCODE = 'check_violation';
  END IF;

  -- Întâi stornul avansului, apoi factura finală (owner, 9 aug 2026).
  IF v_factura.invoice_type = 'standard' AND v_factura.sale_id IS NOT NULL THEN
    SELECT string_agg(a.invoice_number, ', ' ORDER BY a.invoice_number)
      INTO v_avansuri_nestornate
      FROM public.invoices a
     WHERE a.sale_id = v_factura.sale_id
       AND a.invoice_type = 'advance'
       AND a.deleted_at IS NULL
       AND a.invoice_number IS NOT NULL
       AND a.invoice_number !~ '^(DRAFT|TEST-LIVE)-'
       AND NOT EXISTS (
         SELECT 1 FROM public.invoices s
          WHERE s.original_invoice_id = a.id
            AND s.invoice_type = 'storno'
            AND s.deleted_at IS NULL
       );

    IF v_avansuri_nestornate IS NOT NULL THEN
      RAISE EXCEPTION
        'Stornează întâi factura de avans %. Altfel clientul e facturat de două ori pentru aceiaşi bani.',
        v_avansuri_nestornate
        USING ERRCODE = 'check_violation',
              HINT = 'Factura finală se emite pe toată valoarea, după ce avansul a fost stornat integral.';
    END IF;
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
$function$;
