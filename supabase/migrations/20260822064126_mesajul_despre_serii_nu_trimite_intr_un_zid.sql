-- Mesajul despre serii nu mai trimite într-un ecran care nu-l poate ajuta.
--
-- ## Ce se vedea
--
-- Migrarea de acum o oră a pus refuzul corect, dar mesajul se termina cu
-- „Lasă activă doar seria de abonamente, în Setări → Serii de facturi."
--
-- ## De ce e greșit
--
-- Măsurat 22 aug 2026: **zero** conturi au `dealership_id` = firma-platformă.
-- Iar `src/hooks/useInvoiceSeries.ts` cere seriile cu
-- `.eq('dealership_id', profile.dealership_id)` — seriile FIRMEI TALE. Deci
-- ecranul „Setări → Documente" nu poate arăta, nu poate stinge și nu poate
-- naște o serie a firmei-platformă, pentru nimeni. Îndemnul ducea într-un zid.
--
-- Comparație: e ca și cum ți-aș spune „schimbă becul din tabloul electric",
-- iar tabloul e într-o cameră la care nu ai cheie.
--
-- ## Ce se schimbă
--
-- 1. Numele firmei se ia din bază (`v_platforma.company_name`), nu se scrie de
--    mână. O redenumire nu mai face mesajul mincinos.
-- 2. Se listează prefixul ȘI descrierea fiecărei serii — omul trebuie să poată
--    DECIDE care e care, nu doar să afle că sunt două.
-- 3. Îndemnul mută în `hint`, separat de mesaj: mesajul ajunge și ca rând în
--    `esecuri_facturare_abonament.motiv` (unde se citește ca jurnal), hint-ul
--    ajunge în notificare (unde se citește ca instrucțiune).
-- 4. Spune cinstit că deocamdată se face din bază.
--
-- ⚠️ Defect separat, de reparat în altă felie: seriile firmei-platformă sunt
-- inaccesibile din aplicație pentru oricine — nici `declared_at` (declararea la
-- ANAF), nici o serie nouă pe an, nici `current_number` nu se pot atinge. Azi
-- nu doare (seria PK e la 0, zero facturi emise). În ziua lansării, doare.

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
  v_lista      text;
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
  select count(*),
         string_agg(prefix || ' — ' || coalesce(nullif(description, ''), 'fără descriere'), '; ' order by prefix)
    into v_cate_serii, v_lista
    from public.invoice_series
   where dealership_id = v_platforma.id and is_active;

  if v_cate_serii = 0 then
    raise exception '% n-are nicio serie de facturi activă.', v_platforma.company_name
      using errcode = 'no_data_found';
  elsif v_cate_serii > 1 then
    /* 🟥 Mesajul NU trimite în „Setări → Documente". Măsurat 22 aug 2026:
       ZERO conturi au `dealership_id` = firma-platformă, iar
       `useInvoiceSeries` cere seriile firmei din contul tău — deci ecranul
       ăla nu poate arăta și nu poate stinge seria platformei nimănui.
       Un îndemn care duce într-un zid e mai rău decât unul cinstit.
       Numele firmei se ia din bază, nu se scrie de mână: dacă se
       redenumește, mesajul n-are voie să mintă. */
    raise exception
      '% are % serii de facturi active (%). Nu se poate ști din care se taie numărul pentru abonamente, iar un număr tăiat nu se mai dă înapoi.',
      v_platforma.company_name, v_cate_serii, v_lista
      using errcode = 'check_violation',
            hint = 'Lasă activă o singură serie pentru firma-platformă. Deocamdată se face din bază: ecranul Setări → Documente arată doar seriile firmei din contul tău, iar niciun cont nu e al firmei-platformă.';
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
