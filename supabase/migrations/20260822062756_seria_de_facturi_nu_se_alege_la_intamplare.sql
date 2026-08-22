-- Seria de facturi nu se mai alege la întâmplare.
--
-- ## Ce se vedea
--
-- `_emite_factura_abonament` alegea seria din care taie numărul așa:
--
--     select id into v_serie_id from public.invoice_series
--      where dealership_id = v_platforma.id and is_active
--      limit 1;
--
-- Fără `order by` și, mai grav, fără nicio întrebare despre CARE serie e a
-- abonamentelor. Azi PRIMKRON are o singură serie activă (`PK`), deci merge din
-- coincidență de configurare — nu fiindcă e corect. Nimic nu limitează o firmă
-- la o singură serie activă: singurul lacăt e UNIQUE pe `(dealership_id, prefix)`.
--
-- ## Proba (22 aug 2026, tranzacție anulată, 0 rânduri rămase)
--
-- Am pus o a doua serie activă pentru PRIMKRON, prefix `ZZ`, descriere
-- „Serie de altceva — NU de abonamente". Interogarea EXACTĂ din funcție a
-- întors `ZZ`. Adică fix seria greșită.
--
-- ## De ce refuz, și nu `order by`
--
-- `order by created_at` ar alege repetabil, dar tot greșit: ordinea în care au
-- fost create seriile n-are nicio legătură cu care e „seria de abonamente".
-- Determinismul ar ascunde defectul — în loc de un număr greșit la întâmplare,
-- același număr greșit de fiecare dată, în tăcere.
--
-- Comparație: dacă ai două carnete de chitanțe pe birou și nu știi care e al
-- cui, nu rupi din cel de deasupra — întrebi. O foaie ruptă nu se lipește la loc.
--
-- ## Ce se schimbă pentru dealer
--
-- Nimic, azi. În ziua în care PRIMKRON adaugă o a doua serie activă, facturarea
-- abonamentelor se oprește cu un mesaj care spune exact ce e de făcut, în loc
-- să taie un număr din seria greșită. Un act emis nu se rescrie.

CREATE OR REPLACE FUNCTION public._emite_factura_abonament(p_subscription_id uuid, p_creator uuid DEFAULT NULL::uuid, p_stripe_invoice_id text DEFAULT NULL::text, p_hosted_url text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_platforma  record;
  v_date       jsonb;
  v_cont       jsonb;
  v_lipsa      text[];
  v_existenta  text;
  v_factura_id uuid;
  v_serie_id   uuid;
  v_numar      text;
  v_sigla      text;
  v_cate_serii int;
  v_prefixe    text;
begin
  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  /* Antetul legal, ÎNAINTE de a tăia un număr din serie. Un număr tăiat nu se
     mai șterge, deci poarta stă aici, nu după. */
  v_lipsa := public.antetul_legal_lipsa(v_platforma.id);
  if array_length(v_lipsa, 1) > 0 then
    raise exception
      'Fișa PRIMKRON n-are ce cere Legea 31/1990 art. 74 pe factură: %. Completează în Setări → Firmă. Un număr tăiat nu se mai șterge.',
      array_to_string(v_lipsa, ', ')
      using errcode = 'check_violation';
  end if;

  v_cont := v_platforma.bank_accounts -> 0;
  if v_cont is null then
    raise exception 'PRIMKRON n-are niciun cont bancar în fișă. Fără IBAN, clientul nu știe unde să plătească. Completează în Setări → Firmă.'
      using errcode = 'check_violation';
  end if;

  select s.logo_url into v_sigla
    from public.dealership_settings s
   where s.dealership_id = v_platforma.id;

  v_date := public._compune_factura_abonament(p_subscription_id);

  select f.invoice_number into v_existenta
    from public.invoices f
   where f.subscription_id = p_subscription_id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp);
  if v_existenta is not null then
    raise exception 'Luna asta există deja factura % pentru abonamentul ăsta.', v_existenta
      using errcode = 'check_violation';
  end if;

  /* 🟥 Seria NU se alege la întâmplare. `limit 1` fără `order by` lua pur și
     simplu primul rând care ieșea din grămadă. Măsurat 22 aug 2026, într-o
     tranzacție anulată: cu o a doua serie activă numită „NU de abonamente",
     interogarea veche o alegea pe ACEEA. Un `order by` ar fi ales tot
     greșit, doar repetabil — data creării n-are nicio legătură cu „seria de
     abonamente". Așa că atunci când nu se știe, nu se ghicește: se refuză.
     Un număr fiscal tăiat din seria greșită nu se mai dă înapoi. */
  select count(*), string_agg(prefix, ', ' order by prefix)
    into v_cate_serii, v_prefixe
    from public.invoice_series
   where dealership_id = v_platforma.id and is_active;

  if v_cate_serii = 0 then
    raise exception 'PRIMKRON n-are nicio serie de facturi activă.' using errcode = 'no_data_found';
  elsif v_cate_serii > 1 then
    raise exception
      'PRIMKRON are % serii de facturi active (%). Nu se știe din care se taie numărul pentru abonamente, iar un număr tăiat nu se mai dă înapoi. Lasă activă doar seria de abonamente, în Setări → Serii de facturi.',
      v_cate_serii, v_prefixe
      using errcode = 'check_violation';
  end if;

  select id into v_serie_id
    from public.invoice_series
   where dealership_id = v_platforma.id and is_active;

  insert into public.invoices (
    dealership_id, subscription_id, invoice_type, invoice_number, series_id,
    issue_date, due_date, paid_at, currency, regim_marja, anaf_status,
    stripe_invoice_id, stripe_hosted_invoice_url,
    supplier_name, supplier_cui, supplier_reg_com, supplier_address,
    supplier_city, supplier_county, supplier_phone, supplier_email,
    supplier_iban, supplier_bank, supplier_bank_accounts,
    supplier_capital_social, supplier_logo_url,
    customer_name, customer_cui, customer_address, customer_city,
    customer_county, customer_email, customer_phone,
    total_without_vat, vat_total, total_with_vat,
    payment_method, payment_terms, created_by
  ) values (
    v_platforma.id, p_subscription_id, 'standard', 'DRAFT-' || gen_random_uuid(), v_serie_id,
    current_date, (v_date ->> 'scadenta')::date, (v_date ->> 'platit_la')::timestamptz,
    'RON', false, 'draft',
    p_stripe_invoice_id, p_hosted_url,
    v_platforma.company_name, v_platforma.cui, v_platforma.reg_commerce, v_platforma.address,
    v_platforma.city, v_platforma.county, v_platforma.phone, v_platforma.email,
    v_cont ->> 'iban', v_cont ->> 'bank_name', v_platforma.bank_accounts,
    v_platforma.capital_social, v_sigla,
    v_date ->> 'customer_name', v_date ->> 'customer_cui', v_date ->> 'customer_address',
    v_date ->> 'customer_city', v_date ->> 'customer_county',
    v_date ->> 'customer_email', v_date ->> 'customer_phone',
    (v_date ->> 'baza')::numeric, (v_date ->> 'tva')::numeric, (v_date ->> 'total')::numeric,
    'transfer', v_date ->> 'termen', p_creator
  )
  returning id into v_factura_id;

  insert into public.invoice_lines (
    invoice_id, line_no, description, quantity, unit_code,
    unit_price, line_total, vat_rate, vat_amount
  ) values (
    v_factura_id, 1,
    v_date ->> 'descriere',
    -- Se facturează o LUNĂ de abonament, nu o bucată (cod UN/ECE `MON`).
    1, 'LUNA', (v_date ->> 'baza')::numeric, (v_date ->> 'baza')::numeric,
    21, (v_date ->> 'tva')::numeric
  );

  -- Numărul se taie ACUM — generarea E emiterea, ca în fluxul aprobat.
  v_numar := public._atribuie_numar_din_serie(v_serie_id, current_date);
  update public.invoices set invoice_number = v_numar where id = v_factura_id;

  return jsonb_build_object(
    'invoice_id', v_factura_id,
    'invoice_number', v_numar,
    'total', (v_date ->> 'total')::numeric,
    'scadenta', v_date ->> 'scadenta',
    'platita', (v_date ->> 'platit_la') is not null
  );
end;
$function$
