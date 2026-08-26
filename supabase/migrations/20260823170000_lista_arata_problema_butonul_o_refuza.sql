/* ═══════════════════════════════════════════════════════════════════════════
   Lista ARATĂ problema, butonul o REFUZĂ

   ## Ce se vedea

   `/administrare/facturi-abonamente` — ecranul pe care staff-ul emite facturile
   de abonament — nu mai încărca nimic: „Lista nu s-a putut încărca." Nici
   previzualizarea nu se deschidea.

   ## De ce

   Ieri am pus în `_compune_factura_abonament` o poartă care refuză o perioadă
   de prestare mai lungă decât un ciclu de plată (defectul „22.03.2026 –
   04.05.2027, 1 LUNA × 519 lei"). Poarta e bună. Locul era greşit.

   `admin_facturile_abonamentelor` cheamă compunerea pentru FIECARE abonament
   activ, într-un `cross join lateral`. Într-un SELECT, o singură eroare pe un
   singur rând opreşte tot răspunsul — aşa că un abonament cu perioada strâmbă
   stingea lista întreagă. Ca un bec ars pe o ghirlandă veche: nu se stinge
   becul, se stinge şirul, şi nici nu mai vezi care era.

   ## Cum se repară

   Compunerea nu mai ŢIPĂ, ci SCRIE ce nu e în regulă, în cheia `problema`.
   Cine doar arată (lista, previzualizarea) citeşte problema şi o pune sub ochii
   omului. Cine TAIE UN NUMĂR (`_emite_factura_abonament`) o ridică drept
   eroare, cu acelaşi text şi acelaşi cod ca înainte. O regulă, un loc, două
   purtări — după ce anume face fiecare cu ea.

   Cheia `problema` lipseşte cu totul când nu e nicio problemă, ca emiterea să
   întrebe scurt `v_date ? 'problema'`.

   ## Şi previzualizarea spunea două minciuni

   Foaia de probă avea bătute în cuie `unit_code := 'LUNA'` şi `vat_rate := 21`.
   De azi, când Stripe încasează o sumă prorată, actul emis scrie „unitate" şi
   cota chiar încasată — dar previzualizarea ar fi arătat mai departe „LUNA" şi
   „21%%". Previzualizarea care nu seamănă cu hârtia nu e o previzualizare;
   e singura ocazie de a opri un număr ireversibil, şi minţea exact acolo.
   ═══════════════════════════════════════════════════════════════════════════ */

create or replace function public._compune_factura_abonament(
  p_subscription_id uuid,
  p_perioada_start  timestamptz default null,
  p_perioada_end    timestamptz default null,
  p_baza            numeric     default null,
  p_tva             numeric     default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_ab        record;
  v_baza      numeric;
  v_tva       numeric;
  v_cota      numeric;
  v_unitate   text;
  v_de_la     timestamptz;
  v_pana_la   timestamptz;
  v_ciclu     interval;
  v_perioada  text;
  v_platit    timestamptz;
  v_scadenta  date;
  v_problema  text;
  v_cod       text;
  v_hint      text;
begin
  if not (public.has_role(auth.uid(), 'saas_admin'::app_role)
          or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Doar staff-ul Primkron poate compune facturi de abonament.'
      using errcode = '42501';
  end if;

  select s.id, s.status, s.billing_snapshot as poza, s.billing_snapshot_at, s.activated_at,
         s.current_period_start, s.current_period_end,
         p.name as plan, p.price_ron, p.billing_interval,
         d.company_name, d.cui, d.address, d.city, d.county, d.email, d.phone
    into v_ab
    from public.subscriptions s
    join public.subscription_plans p on p.id = s.plan_id
    join public.dealerships d on d.id = s.dealership_id
   where s.id = p_subscription_id
     -- `suspended` = plata reînnoirii a picat, dar perioada plătită încă ţine.
     and s.status in ('active', 'suspended');
  if not found then
    raise exception 'Abonamentul nu există sau nu mai e în perioada plătită.'
      using errcode = 'no_data_found';
  end if;

  /* 🟥 Banii de pe act sunt banii din BANCĂ, nu preţul din raft.
     Până azi scria mereu `price_ron`, preţul plin al planului. La o schimbare
     de plan la mijloc de lună Stripe încasează proporţional (130 lei, să
     zicem), iar actul ar fi scris 519 — extrasul de cont şi hârtia n-ar mai fi
     spus acelaşi lucru. La fel la un cupon: `allow_promotion_codes` e pornit pe
     pagina de plată, deci reducerea e la o apăsare distanţă.

     🟥 Şi se compară NETUL cu netul. `invoice.total` de la Stripe e CU TVA
     (preţurile din Stripe sunt nete, iar cota de 21% se pune peste, cu
     `inclusive: false`): 519 × 1,21 = 627,99. O poartă care ar fi comparat
     `total` cu `price_ron` n-ar fi lăsat să treacă NICIO factură.

     Când nu vine nimic de la Stripe (butonul manual din panou), se cade pe
     preţul planului, ca înainte. */
  v_baza := coalesce(p_baza, v_ab.price_ron);
  v_tva  := coalesce(p_tva,  round(v_baza * 0.21, 2));

  if v_baza <= 0 then
    v_problema := format(
      'Suma încasată de Stripe e %s lei. Nu se emite o factură fiscală pe zero sau pe minus — o probă gratuită nu se facturează, iar un credit se stornează, nu se facturează.',
      v_baza);
    v_cod := 'check_violation';
  end if;

  /* Un client român, plătitor de TVA, nu poate primi o factură cu TVA zero.
     Dacă Stripe n-a pus cota, s-a stricat ceva la configurarea ei — vezi
     `web/src/lib/stripe-tva.ts`. Mai bine o alarmă decât un act greşit. */
  if v_problema is null and v_tva <= 0 then
    v_problema := format(
      'Stripe a încasat %s lei FĂRĂ TVA. Cota de %s%% nu s-a aplicat — se verifică `cotaDeTva` înainte de a tăia un număr.',
      v_baza, public.cota_tva_standard());
    v_cod := 'check_violation';
  end if;

  /* 🟥 Cota scrisă pe linie e cota chiar ÎNCASATĂ, socotită din cei doi bani.
     Până azi linia purta un `21` bătut în cuie — a patra copie a aceleiaşi
     cifre. Dacă mâine cota se schimbă pe site şi în bază nu, Stripe ar încasa
     19%%, iar hârtia ar scrie 21%% lângă suma de 19%%: un act care se contrazice
     singur la aritmetică, adică exact ce caută un control.

     Rotunjirea la ban a lui Stripe mişcă procentul cu sutimi (o sumă prorată
     poate ieşi „20,99%%"), iar o cotă de 20,99%% nu există în lege. Aşa că ce
     cade la o şchioapă de cota legală SE SCRIE ca fiind cota legală; ce e
     chiar altceva se scrie aşa cum e, ca hârtia să rămână coerentă cu banii.
     Sursa unică a cotei: `cota_tva_standard()`, oglinda SQL a lui
     `COTA_TVA_STANDARD` din `src/lib/fiscal/cotaTva.ts`. */
  if v_baza > 0 and v_tva > 0 then
    v_cota := round(v_tva / v_baza * 100, 2);
    if abs(v_cota - public.cota_tva_standard()) <= 0.05 then
      v_cota := public.cota_tva_standard();
    end if;
  else
    -- Sume rupte: nu se împarte la zero doar ca să se umple o rubrică.
    v_cota := public.cota_tva_standard();
  end if;

  /* Ce scrie pe linie. „1 LUNA" e adevărat doar când s-a plătit exact o lună
     întreagă de abonament. La o sumă prorată, unitatea devine „unitate" (codul
     UN/ECE `C62`), iar perioada scrisă alături spune pentru ce anume. */
  v_unitate := case when v_baza = v_ab.price_ron then 'LUNA' else 'unitate' end;

  /* 🟥 Perioada de prestare — de la cine o ŞTIE, nu de la cine o are pe aproape.
     Semnalul Stripe o aduce de pe linia facturii lui: exact intervalul pentru
     care s-a cerut plata. Când nu vine de acolo (butonul manual din panou),
     cădem pe coloanele din bază — şi le verificăm, pentru că `current_period_start`
     a stat nemişcat ani de zile. */
  v_de_la   := coalesce(p_perioada_start, v_ab.current_period_start);
  v_pana_la := coalesce(p_perioada_end,   v_ab.current_period_end);

  if v_de_la is null or v_pana_la is null or v_pana_la <= v_de_la then
    v_problema := coalesce(v_problema, format(
      'Perioada de prestare nu se poate scrie: de la %s până la %s. Fără ea, factura n-ar spune ce serviciu s-a prestat (Cod fiscal art. 319).',
      coalesce(to_char(v_de_la, 'DD.MM.YYYY'), '(gol)'),
      coalesce(to_char(v_pana_la, 'DD.MM.YYYY'), '(gol)')));
    v_cod := coalesce(v_cod, 'check_violation');
  end if;

  /* Cât ţine un ciclu al planului. Nu se ghiceşte: dacă intervalul e unul pe
     care nu-l cunoaştem, ne oprim aici în loc să lăsăm o poartă care spune
     mereu „da". */
  v_ciclu := case v_ab.billing_interval
               when 'monthly' then interval '1 month'
               when 'yearly'  then interval '1 year'
               else null
             end;
  if v_ciclu is null then
    v_problema := coalesce(v_problema, format(
      'Planul „%s" se facturează la „%s", un ritm pe care factura nu știe să-l verifice. Adaugă-l în `_compune_factura_abonament` înainte de a tăia un număr.',
      v_ab.plan, coalesce(v_ab.billing_interval, '(gol)')));
    v_cod := coalesce(v_cod, 'check_violation');
  end if;

  /* 🟥 Poarta care ar fi prins defectul de azi. Linia de pe factură spune
     „1 LUNA la 519 lei". Dacă perioada scrisă alături e de 13 luni, hârtia se
     contrazice singură — şi nimeni n-o mai poate îndrepta după ce numărul e
     tăiat. Marginea de o săptămână acoperă lunile inegale şi mutarea zilei de
     facturare. Perioadele mai SCURTE decât un ciclu sunt în regulă: aşa arată
     o trecere de la probă la plată sau o schimbare de plan la mijloc de lună. */
  if v_problema is null and v_ciclu is not null and v_de_la is not null and v_pana_la is not null
     and v_pana_la - v_de_la > v_ciclu + interval '7 days' then
    v_problema := format(
      'Perioada de prestare (%s – %s) e mai lungă decât un ciclu de „%s", dar linia facturii cere prețul unuia singur. Nu se emite pe ghicite: perioada trebuie să vină de pe factura Stripe.',
      to_char(v_de_la, 'DD.MM.YYYY'), to_char(v_pana_la, 'DD.MM.YYYY'), v_ab.billing_interval);
    v_cod  := 'check_violation';
    v_hint := 'Rândul de abonament are `current_period_start` vechi (se mișcă abia de la prima plată prin Stripe). Factura se emite singură din semnalul `invoice.paid` / `invoice.payment_failed`.';
  end if;

  /* 🟥 Pe hârtie se scrie un interval ÎNCHIS. Stripe dă capătul ca fiind clipa
     în care începe luna următoare (01.10, ora 09:23). Tipărit aşa, 1 octombrie
     ar apărea pe DOUĂ facturi la rând: ultima zi de pe factura lui septembrie
     ŞI prima zi de pe a lui octombrie. La un control, aceeaşi zi facturată de
     două ori e greu de apărat.

     În BAZĂ rămâne clipa lui Stripe (`service_period_end`) — după ea se
     recunoaşte ciclul şi se prinde dublura. Doar afişarea scade o zi.
     `greatest` păzeşte cazul unui ciclu mai scurt de o zi: nu se scrie
     niciodată un sfârşit dinaintea începutului. Temeiul: art. 281 alin. (8)
     Cod fiscal — perioada de decontare la prestările continue. */
  v_perioada := case
                  when v_de_la is null or v_pana_la is null or v_pana_la <= v_de_la
                    then null
                  else to_char(v_de_la, 'DD.MM.YYYY') || ' – ' ||
                       to_char(greatest(v_pana_la - interval '1 day', v_de_la), 'DD.MM.YYYY')
                end;

  /* Când au intrat banii pentru perioada asta. `suspended` înseamnă chiar că
     N-AU intrat. Pentru restul luăm ce ŞTIE baza; dacă n-are nimic, rămâne gol
     — nu inventăm o dată de plată. */
  v_platit := case
                when v_ab.status = 'suspended' then null
                else coalesce(v_ab.billing_snapshot_at, v_ab.activated_at)
              end;

  /* Banii au intrat ⇒ nu mai e nimic de aşteptat, termenul e ziua emiterii.
     N-au intrat ⇒ termenul E ziua în care se închide uşa. Nu se socoteşte a
     doua oară: aceeaşi funcţie ca poarta. */
  v_scadenta := case
                  when v_platit is not null then current_date
                  else public.accesul_se_inchide_la(v_ab.status, v_ab.current_period_end)::date
                end;

  return jsonb_build_object(
    'customer_name',    coalesce(nullif(trim(v_ab.poza ->> 'name'), ''),    v_ab.company_name),
    'customer_cui',     case
                          when v_ab.poza is not null then nullif(trim(v_ab.poza ->> 'cui'), '')
                          else v_ab.cui
                        end,
    'customer_address', coalesce(nullif(trim(v_ab.poza ->> 'address'), ''), v_ab.address),
    'customer_city',    coalesce(nullif(trim(v_ab.poza ->> 'city'), ''),    v_ab.city),
    'customer_county',  coalesce(nullif(trim(v_ab.poza ->> 'county'), ''),  v_ab.county),
    'customer_email',   coalesce(nullif(trim(v_ab.poza ->> 'email'), ''),   v_ab.email),
    'customer_phone',   coalesce(nullif(trim(v_ab.poza ->> 'phone'), ''),   v_ab.phone),
    'plan',      v_ab.plan,
    'descriere', case
                   when v_perioada is null then 'Abonament ' || v_ab.plan || ' — CRM Primkron'
                   else 'Abonament ' || v_ab.plan || ' — CRM Primkron (perioada de prestare ' || v_perioada || ')'
                 end,
    'perioada_start', v_de_la,
    'perioada_end',   v_pana_la,
    'baza',    v_baza,
    'tva',     v_tva,
    'total',   v_baza + v_tva,
    'unitate', v_unitate,
    'cota',    v_cota,
    'stare',    v_ab.status,
    'scadenta', v_scadenta,
    'platit_la', v_platit,
    'termen', case
                when v_platit is not null then 'Achitată'
                else 'Plata până la ' || to_char(v_scadenta, 'DD.MM.YYYY')
              end
  )
  /* 🟥 Cheia „problema" apare DOAR când chiar e una. Aşa emiterea poate întreba
     scurt `v_date ? 'problema'`, iar ecranele care doar ARATĂ nu se lovesc de o
     rubrică goală pe care ar trebui s-o filtreze singure. */
  || case
       when v_problema is null then '{}'::jsonb
       else jsonb_build_object('problema', v_problema, 'cod', v_cod, 'hint', v_hint)
     end;
end;
$function$;

revoke all on function public._compune_factura_abonament(uuid, timestamptz, timestamptz, numeric, numeric)
  from public, anon, authenticated;

create or replace function public._emite_factura_abonament(
  p_subscription_id  uuid,
  p_creator          uuid        default null,
  p_stripe_invoice_id text       default null,
  p_hosted_url       text        default null,
  p_perioada_start   timestamptz default null,
  p_perioada_end     timestamptz default null,
  p_baza             numeric     default null,
  p_tva              numeric     default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
/* 🟥 Al doilea defect, găsit stând în aceeaşi funcţie. Ceasul bazei e pe UTC,
   iar aici se scria `current_date` fără să se spună a cui zi e. Măsurat 23 aug
   2026: la ora 01:30 în România (01.10.2026), baza răspunde `2026-09-30`. Adică
   o factură emisă în noaptea de 1 octombrie ar fi purtat data de 30 septembrie
   — altă lună fiscală, alt număr din serie, şi nimic de îndreptat după aceea.
   Sora ei, `_compune_factura_abonament`, avea de mult ceasul pe Bucureşti; cele
   două jumătăţi ale aceleiaşi hârtii nu erau de acord ce zi e. */
set "TimeZone" to 'Europe/Bucharest'
as $function$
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
  v_de_la      timestamptz;
  v_pana_la    timestamptz;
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

  v_date := public._compune_factura_abonament(
              p_subscription_id, p_perioada_start, p_perioada_end, p_baza, p_tva);

  /* 🟥 Aici se OPREŞTE, nu la compunere. Compunerea e citită şi de listă, şi de
     previzualizare — ecrane care doar arată. Dacă ea ar ridica, un singur
     abonament cu perioada strâmbă ar stinge toată lista adminului, iar omul
     n-ar mai vedea nici măcar care e cel stricat. Aşa: ele arată problema
     scrisă pe rând, iar butonul care taie numărul refuză. */
  if v_date ? 'problema' then
    raise exception '%', v_date ->> 'problema'
      using errcode = coalesce(v_date ->> 'cod', 'check_violation'),
            hint    = coalesce(v_date ->> 'hint', 'Vezi rândul din „Facturi abonamente" — problema e scrisă acolo.');
  end if;
  v_de_la   := (v_date ->> 'perioada_start')::timestamptz;
  v_pana_la := (v_date ->> 'perioada_end')::timestamptz;

  /* 🟥 Paza anti-duplicat se uită la PERIOADA PRESTATĂ, nu la luna emiterii.
     O factură întârziată nu mai are voie s-o omoare pe a lunii curente. */
  select f.invoice_number into v_existenta
    from public.invoices f
   where f.subscription_id = p_subscription_id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and f.service_period_start is not null
     and f.service_period_end is not null
     and f.service_period_start < v_pana_la
     and f.service_period_end   > v_de_la
   order by f.issue_date
   limit 1;
  if v_existenta is not null then
    raise exception
      'Perioada % – % e deja facturată, pe %.',
      to_char(v_de_la, 'DD.MM.YYYY'), to_char(v_pana_la, 'DD.MM.YYYY'), v_existenta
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
    service_period_start, service_period_end,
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
    v_de_la, v_pana_la,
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
    /* Unitatea vine de la compunere: „LUNA" (cod UN/ECE `MON`) când s-a plătit
       o lună întreagă, „unitate" (`C62`) la o sumă prorată. Traducerea în cod
       pentru e-Factura o face `src/lib/efactura/unitatiMasura.ts`. */
    1, v_date ->> 'unitate', (v_date ->> 'baza')::numeric, (v_date ->> 'baza')::numeric,
    (v_date ->> 'cota')::numeric, (v_date ->> 'tva')::numeric
  );

  -- Numărul se taie ACUM — generarea E emiterea, ca în fluxul aprobat.
  v_numar := public._atribuie_numar_din_serie(v_serie_id, current_date);
  update public.invoices set invoice_number = v_numar where id = v_factura_id;

  return jsonb_build_object(
    'invoice_id', v_factura_id,
    'invoice_number', v_numar,
    'total', (v_date ->> 'total')::numeric,
    'scadenta', v_date ->> 'scadenta',
    'perioada_start', v_de_la,
    'perioada_end', v_pana_la,
    'platita', (v_date ->> 'platit_la') is not null
  );
end;
$function$;

revoke all on function public._emite_factura_abonament(uuid, uuid, text, text, timestamptz, timestamptz, numeric, numeric)
  from public, anon, authenticated;

/* ───────────────────────────────────────────────────────────────────────────
   Lista de lucru a adminului. Se aruncă întâi, fiindcă îşi schimbă coloanele
   (apare `problema`), iar Postgres nu lasă un `create or replace` să mişte
   forma a ceea ce întoarce o funcţie.
   ─────────────────────────────────────────────────────────────────────────── */
drop function if exists public.admin_facturile_abonamentelor();

create or replace function public.admin_facturile_abonamentelor()
returns table(
  subscription_id uuid, dealer text, plan text,
  baza_ron numeric, tva_ron numeric, total_ron numeric,
  cota_tva numeric,
  perioada_start date, perioada_end date,
  invoice_id uuid, invoice_number text, anaf_status text,
  emisa_la date, scadenta date, platita boolean, link_de_plata text,
  problema text)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
/* 🟥 Ceasul bazei e UTC. „01.02.2027, ora 00:00" pe ceasul românesc e „31.01,
   ora 22:00" pe cel al bazei — tăiat la zi, ar fi ieşit ziua dinainte pe tot
   ecranul. Aceeaşi potrivire ca la compunere. */
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma uuid;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select id into v_platforma from public.dealerships where is_platform;

  return query
  with de_emis as (
    select s.id                                   as sub_id,
           (c.calc ->> 'customer_name')::text     as dealer,
           (c.calc ->> 'plan')::text              as plan,
           (c.calc ->> 'baza')::numeric           as baza,
           (c.calc ->> 'tva')::numeric            as tva,
           (c.calc ->> 'total')::numeric          as total,
           (c.calc ->> 'cota')::numeric           as cota,
           /* 🟥 Perioada de pe rând e cea pe care ar SCRIE-O factura, nu cea din
              coloanele abonamentului. Până azi lista arăta `current_period_*`,
              adică exact perechea în care jumătate stătea pe loc. */
           (c.calc ->> 'perioada_start')::date    as p_start,
           (c.calc ->> 'perioada_end')::date      as p_end,
           f.id                                   as inv_id,
           f.invoice_number,
           f.anaf_status,
           f.issue_date,
           f.due_date,
           (f.paid_at is not null)                as platita,
           f.stripe_hosted_invoice_url            as link,
           (c.calc ->> 'problema')::text          as problema
      from public.subscriptions s
      join public.dealerships d on d.id = s.dealership_id
      cross join lateral (select public._compune_factura_abonament(s.id) as calc) c
      left join public.invoices f
        on f.subscription_id = s.id
       and f.invoice_type = 'standard'
       and f.deleted_at is null
       and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp)
       -- Acelaşi vocabular ca în `_compune_factura_abonament`. Dacă cele două
       -- s-ar despărţi, un dealer ar apărea în listă şi ar crăpa la generare.
     where s.status in ('active', 'suspended')
       and not d.is_platform
  ),
  arhiva as (
    -- Tot ce a emis PRIMKRON şi nu e deja pe lista de mai sus. Aici intră şi
    -- facturile lunilor trecute, şi stornurile, şi cele rămase fără abonament.
    -- Numele clientului se ia de pe ACT — e îngheţat acolo la emitere şi nu se
    -- schimbă nici dacă firma dispare.
    select null::uuid,
           coalesce(nullif(trim(f.customer_name), ''), 'client fără nume'),
           null::text,                 -- planul nu e scris pe factură ca rubrică
           f.total_without_vat,
           f.vat_total,
           f.total_with_vat,
           /* Cota de pe ACT, citită de pe linie — nu cea de azi. O factură din
              iulie 2025 poartă 19%, şi aşa trebuie să rămână pe ecran. */
           (select l.vat_rate from public.invoice_lines l
             where l.invoice_id = f.id order by l.line_no limit 1),
           -- Perioada de prestare e scrisă pe act de ieri încoace; pentru
           -- actele mai vechi rămâne goală, nu ghicită.
           f.service_period_start::date,
           f.service_period_end::date,
           f.id,
           f.invoice_number,
           f.anaf_status,
           f.issue_date,
           f.due_date,
           (f.paid_at is not null),
           f.stripe_hosted_invoice_url,
           null::text                  -- un act deja emis n-are ce problemă să aibă
      from public.invoices f
     where f.dealership_id = v_platforma
       and f.deleted_at is null
       and not exists (select 1 from de_emis e where e.inv_id = f.id)
  )
  select * from (
    select * from de_emis
    union all
    select * from arhiva
  ) tot
  -- Întâi ce e de făcut (fără factură), apoi actele, de la cel mai nou.
  order by (tot.inv_id is not null), tot.issue_date desc nulls last, tot.dealer;
end;
$function$;

revoke all on function public.admin_facturile_abonamentelor() from public, anon;

/* ───────────────────────────────────────────────────────────────────────────
   Previzualizarea: foaia de probă trebuie să semene cu hârtia care va ieşi.
   ─────────────────────────────────────────────────────────────────────────── */
create or replace function public.admin_previzualizeaza_factura_abonament(p_subscription_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_platforma record;
  v_cont      jsonb;
  v_date      jsonb;
  v_sigla     text;
  v_f         public.invoices%rowtype;
  v_l         public.invoice_lines%rowtype;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select * into v_platforma from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- FĂRĂ garda de antet: previzualizarea arată golurile ca spaţii de completat.
  -- Garda rămâne doar pe emitere, unde numărul e ireversibil.
  v_cont := v_platforma.bank_accounts -> 0;
  v_date := public._compune_factura_abonament(p_subscription_id);

  /* 🟥 Nu se desenează o foaie pe care emiterea o va refuza. Se spune de ce, cu
     acelaşi text pe care l-ar da butonul — omul citeşte o dată, nu de două ori
     lucruri diferite. */
  if v_date ? 'problema' then
    return jsonb_build_object(
      'problema', v_date ->> 'problema',
      'hint',     v_date ->> 'hint');
  end if;

  select s.logo_url into v_sigla
    from public.dealership_settings s
   where s.dealership_id = v_platforma.id;

  v_f.id                      := p_subscription_id;
  v_f.dealership_id           := v_platforma.id;
  v_f.subscription_id         := p_subscription_id;
  v_f.invoice_type            := 'standard';
  v_f.invoice_number          := '';           -- numărul se taie DOAR la emitere
  v_f.issue_date              := current_date;
  v_f.due_date                := (v_date ->> 'scadenta')::date;
  v_f.paid_at                 := (v_date ->> 'platit_la')::timestamptz;
  v_f.service_period_start    := (v_date ->> 'perioada_start')::timestamptz;
  v_f.service_period_end      := (v_date ->> 'perioada_end')::timestamptz;
  v_f.currency                := 'RON';
  v_f.regim_marja             := false;
  v_f.anaf_status             := 'draft';
  v_f.supplier_name           := v_platforma.company_name;
  v_f.supplier_cui            := v_platforma.cui;
  v_f.supplier_reg_com        := v_platforma.reg_commerce;
  v_f.supplier_address        := v_platforma.address;
  v_f.supplier_city           := v_platforma.city;
  v_f.supplier_county         := v_platforma.county;
  v_f.supplier_phone          := v_platforma.phone;
  v_f.supplier_email          := v_platforma.email;
  v_f.supplier_iban           := v_cont ->> 'iban';
  v_f.supplier_bank           := v_cont ->> 'bank_name';
  -- Lista ÎNTREAGĂ, ca pe factura emisă. Previzualizarea care arată un
  -- singur cont şi hârtia care arată două ar fi exact defectul de acum
  -- două zile: singura ocazie de a opri un număr ireversibil e ecranul ăsta.
  v_f.supplier_bank_accounts  := v_platforma.bank_accounts;
  v_f.supplier_capital_social := v_platforma.capital_social;
  v_f.supplier_logo_url       := v_sigla;
  v_f.customer_name           := v_date ->> 'customer_name';
  v_f.customer_cui            := v_date ->> 'customer_cui';
  v_f.customer_address        := v_date ->> 'customer_address';
  v_f.customer_city           := v_date ->> 'customer_city';
  v_f.customer_county         := v_date ->> 'customer_county';
  v_f.customer_email          := v_date ->> 'customer_email';
  v_f.customer_phone          := v_date ->> 'customer_phone';
  v_f.total_without_vat       := (v_date ->> 'baza')::numeric;
  v_f.vat_total               := (v_date ->> 'tva')::numeric;
  v_f.total_with_vat          := (v_date ->> 'total')::numeric;
  v_f.payment_method          := 'transfer';
  v_f.payment_terms           := v_date ->> 'termen';

  v_l.id          := '00000000-0000-0000-0000-000000000000';
  v_l.invoice_id  := p_subscription_id;
  v_l.line_no     := 1;
  v_l.description := v_date ->> 'descriere';
  v_l.quantity    := 1;
  /* 🟥 Unitatea şi cota vin de la compunere, ca pe actul emis. Bătute în cuie
     („LUNA", „21") ar fi arătat o lună întreagă acolo unde Stripe a încasat o
     sumă prorată, şi cota veche după o schimbare de cotă. */
  v_l.unit_code   := v_date ->> 'unitate';
  v_l.unit_price  := (v_date ->> 'baza')::numeric;
  v_l.line_total  := (v_date ->> 'baza')::numeric;
  v_l.vat_rate    := (v_date ->> 'cota')::numeric;
  v_l.vat_amount  := (v_date ->> 'tva')::numeric;

  return jsonb_build_object(
    'factura', to_jsonb(v_f),
    'linii', jsonb_build_array(to_jsonb(v_l)),
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

revoke all on function public.admin_previzualizeaza_factura_abonament(uuid) from public, anon;
