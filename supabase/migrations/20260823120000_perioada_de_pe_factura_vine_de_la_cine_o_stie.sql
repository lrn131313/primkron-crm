/* ═══════════════════════════════════════════════════════════════════════════
   Perioada de pe factura de abonament vine de la cine o ŞTIE

   ## Ce se vedea

   Pe factura unui dealer scria:

       „Abonament Platinum — CRM Primkron (22.03.2026 – 04.05.2027)"
       1 LUNA × 519,00 lei

   Adică: hârtia spune că i-am prestat un an şi jumătate de serviciu, iar
   dedesubt îi cerem preţul unei singure luni. Măsurat pe bază 23 aug 2026,
   într-o tranzacţie anulată.

   ## De ce

   Textul se făcea din `subscriptions.current_period_start` şi
   `current_period_end`. Al doilea se împinge la fiecare plată. Primul se scria
   O SINGURĂ DATĂ, la naşterea rândului, şi nu se mai atingea niciodată.
   Comparaţie: un chitanţier la care schimbi mereu data de sfârşit, dar data de
   început rămâne cea din ziua în care ai cumpărat chitanţierul. Cu fiecare
   lună, intervalul se lăţeşte.

   Deci NU e un defect al plăţilor picate: e al fiecărei facturi de la a doua
   reînnoire încolo.

   Şi mai e ceva, care se repară doar aşa: când plata reînnoirii PICĂ, Stripe
   nu împinge perioada abonamentului. Rândul din bază arată luna VECHE, cea
   plătită — dar factura pe care i-o trimitem e pentru luna NOUĂ, cea pe care o
   consumă acum, în graţie. Rândul din bază n-are de unde şti asta. Numai
   factura de la Stripe ştie.

   ## Ce se schimbă

   1. `_compune_factura_abonament` primeşte perioada ca PARAMETRU. Cine o ştie
      — semnalul Stripe — o dă. Cine n-o are, cade pe coloanele din bază.
   2. O poartă nouă: perioada scrisă pe hârtie n-are voie să fie mai lungă
      decât ciclul de facturare al planului plus o săptămână. Un „1 LUNA" nu
      poate presta 13 luni. Când socoteala nu se leagă, NU se emite —
      exact ca la seria de facturi: un număr tăiat nu se mai dă înapoi.
   3. `sync_subscription_from_site` împinge de acum şi `current_period_start`,
      ca drumul de rezervă să spună adevărul de la prima plată reală încolo.

   4. `_emite_factura_abonament` capătă ceasul Bucureştiului. Scria data de pe
      hârtie cu `current_date` pe ceasul UTC al bazei: o factură emisă la 01:30
      noaptea în România primea data zilei precedente — uneori din altă LUNĂ.

   Rândurile vechi NU se ating şi nu se ghiceşte nimic pentru ele: toate cele 6
   abonamente de azi sunt ACORDATE (`motiv` gol), niciunul n-a trecut printr-o
   plată Stripe. Pentru ele butonul manual va refuza, spunând de ce.
   ═══════════════════════════════════════════════════════════════════════════ */

-- ── 1. Compunerea ──────────────────────────────────────────────────────────
-- Semnătura se schimbă, deci se dă întâi jos: altfel rămân două funcţii cu
-- acelaşi nume şi apelul cu un singur argument devine ambiguu.
drop function if exists public._compune_factura_abonament(uuid);

create or replace function public._compune_factura_abonament(
  p_subscription_id uuid,
  p_perioada_start  timestamptz default null,
  p_perioada_end    timestamptz default null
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
  v_de_la     timestamptz;
  v_pana_la   timestamptz;
  v_ciclu     interval;
  v_perioada  text;
  v_platit    timestamptz;
  v_scadenta  date;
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

  v_baza := v_ab.price_ron;
  v_tva  := round(v_baza * 0.21, 2);

  /* 🟥 Perioada de prestare — de la cine o ŞTIE, nu de la cine o are pe aproape.
     Semnalul Stripe o aduce de pe linia facturii lui: exact intervalul pentru
     care s-a cerut plata. Când nu vine de acolo (butonul manual din panou),
     cădem pe coloanele din bază — şi le verificăm, pentru că `current_period_start`
     a stat nemişcat ani de zile. */
  v_de_la   := coalesce(p_perioada_start, v_ab.current_period_start);
  v_pana_la := coalesce(p_perioada_end,   v_ab.current_period_end);

  if v_de_la is null or v_pana_la is null or v_pana_la <= v_de_la then
    raise exception
      'Perioada de prestare nu se poate scrie: de la % până la %. Fără ea, factura n-ar spune ce serviciu s-a prestat (Cod fiscal art. 319).',
      coalesce(to_char(v_de_la, 'DD.MM.YYYY'), '(gol)'),
      coalesce(to_char(v_pana_la, 'DD.MM.YYYY'), '(gol)')
      using errcode = 'check_violation';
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
    raise exception
      'Planul „%" se facturează la „%", un ritm pe care factura nu știe să-l verifice. Adaugă-l în `_compune_factura_abonament` înainte de a tăia un număr.',
      v_ab.plan, coalesce(v_ab.billing_interval, '(gol)')
      using errcode = 'check_violation';
  end if;

  /* 🟥 Poarta care ar fi prins defectul de azi. Linia de pe factură spune
     „1 LUNA la 519 lei". Dacă perioada scrisă alături e de 13 luni, hârtia se
     contrazice singură — şi nimeni n-o mai poate îndrepta după ce numărul e
     tăiat. Marginea de o săptămână acoperă lunile inegale şi mutarea zilei de
     facturare. Perioadele mai SCURTE decât un ciclu sunt în regulă: aşa arată
     o trecere de la probă la plată sau o schimbare de plan la mijloc de lună. */
  if v_pana_la - v_de_la > v_ciclu + interval '7 days' then
    raise exception
      'Perioada de prestare (% – %) e mai lungă decât un ciclu de „%", dar linia facturii cere prețul unuia singur. Nu se emite pe ghicite: perioada trebuie să vină de pe factura Stripe.',
      to_char(v_de_la, 'DD.MM.YYYY'), to_char(v_pana_la, 'DD.MM.YYYY'), v_ab.billing_interval
      using errcode = 'check_violation',
            hint = 'Rândul de abonament are `current_period_start` vechi (se mișcă abia de la prima plată prin Stripe). Factura se emite singură din semnalul `invoice.paid` / `invoice.payment_failed`.';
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
  v_perioada := to_char(v_de_la, 'DD.MM.YYYY') || ' – ' ||
                to_char(greatest(v_pana_la - interval '1 day', v_de_la), 'DD.MM.YYYY');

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
    'descriere', 'Abonament ' || v_ab.plan || ' — CRM Primkron (perioada de prestare ' || v_perioada || ')',
    'perioada_start', v_de_la,
    'perioada_end',   v_pana_la,
    'baza',  v_baza,
    'tva',   v_tva,
    'total', v_baza + v_tva,
    'stare',    v_ab.status,
    'scadenta', v_scadenta,
    'platit_la', v_platit,
    'termen', case
                when v_platit is not null then 'Achitată'
                else 'Plata până la ' || to_char(v_scadenta, 'DD.MM.YYYY')
              end
  );
end;
$function$;

revoke all on function public._compune_factura_abonament(uuid, timestamptz, timestamptz)
  from public, anon, authenticated;


-- ── 2. Perioada se SCRIE pe factură, nu doar în propoziţie ─────────────────
/* Până azi intervalul trăia numai în textul liniei („…(22.03.2026 – 04.05.2027)").
   Un text nu se poate întreba. De aceea paza anti-duplicat se uita la LUNA
   emiterii — şi asta o făcea să greşească în ambele feluri:

   - factura lunii august, oglindită cu întârziere pe 2 septembrie, BLOCA
     factura lui septembrie („există deja o factură luna asta"). Un act fiscal
     pierdut, nu doar amânat;
   - iar dacă două cicluri cădeau în aceeaşi lună calendaristică, nu prindea
     nimic.

   De acum perioada e o COLOANĂ, iar regula stă în BAZĂ (indice unic), nu doar
   în funcţie: un abonament nu poate avea două facturi pentru acelaşi ciclu. */
alter table public.invoices
  add column if not exists service_period_start timestamptz,
  add column if not exists service_period_end   timestamptz;

comment on column public.invoices.service_period_start is
  'Începutul perioadei de prestare (abonamente). Vine de pe linia facturii Stripe.';
comment on column public.invoices.service_period_end is
  'Sfârşitul perioadei de prestare (abonamente). Vine de pe linia facturii Stripe.';

alter table public.invoices
  drop constraint if exists invoices_perioada_de_prestare_are_sens;
alter table public.invoices
  add constraint invoices_perioada_de_prestare_are_sens
  check (
    (service_period_start is null and service_period_end is null)
    or (service_period_start is not null and service_period_end is not null
        and service_period_end > service_period_start)
  );

/* Regula în bază, nu doar în funcţie — şi ACEEAŞI regulă ca în funcţie.

   🟥 Prima încercare a fost un indice unic pe `(subscription_id,
   service_period_start)`. Nu e acelaşi lucru: funcţia refuză orice
   SUPRAPUNERE, indicele refuza doar acelaşi ÎNCEPUT. Iar `select … limit 1`
   din funcţie nu blochează niciun rând, deci două livrări Stripe concurente
   cu începuturi diferite dar suprapuse (o factură de regularizare şi una de
   ciclu) treceau amândouă pe lângă amândouă pazele. Comentariul spunea că
   regula stă în bază; nu stătea.

   O constrângere de excludere chiar exprimă „nu două acte pentru acelaşi
   serviciu". `[)` = interval semi-deschis, ca în funcţie: luna care începe
   fix când se termină cea dinainte NU se suprapune.

   Probat 23 aug 2026, tranzacţie anulată:
     suprapunere cu alt început → 23P01 · luna lipită → trece
     storno pe aceeaşi perioadă → trece · alt abonament, aceeaşi lună → trece

   Rândurile vechi (perioadă goală) rămân neatinse şi nu blochează pe nimeni —
   vezi regula „datele existente nu sunt criteriu de design". */
create extension if not exists btree_gist with schema extensions;

drop index if exists public.invoices_o_factura_pe_perioada_de_abonament;
alter table public.invoices
  drop constraint if exists invoices_o_perioada_o_singura_data;
alter table public.invoices
  add constraint invoices_o_perioada_o_singura_data
  exclude using gist (
    subscription_id with =,
    tstzrange(service_period_start, service_period_end, '[)') with &&
  ) where (invoice_type = 'standard'
           and deleted_at is null
           and subscription_id is not null
           and service_period_start is not null
           and service_period_end is not null);


-- ── 3. Emiterea ────────────────────────────────────────────────────────────
drop function if exists public._emite_factura_abonament(uuid, uuid, text, text);

create or replace function public._emite_factura_abonament(
  p_subscription_id  uuid,
  p_creator          uuid        default null,
  p_stripe_invoice_id text       default null,
  p_hosted_url       text        default null,
  p_perioada_start   timestamptz default null,
  p_perioada_end     timestamptz default null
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

  v_date := public._compune_factura_abonament(p_subscription_id, p_perioada_start, p_perioada_end);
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
    'perioada_start', v_de_la,
    'perioada_end', v_pana_la,
    'platita', (v_date ->> 'platit_la') is not null
  );
end;
$function$;

revoke all on function public._emite_factura_abonament(uuid, uuid, text, text, timestamptz, timestamptz)
  from public, anon, authenticated;


-- ── 4. Semnalul Stripe duce perioada mai departe ───────────────────────────
drop function if exists public.factura_de_abonament_din_semnal_stripe(uuid, text, text, timestamptz);

create or replace function public.factura_de_abonament_din_semnal_stripe(
  p_user_id          uuid,
  p_stripe_invoice_id text,
  p_hosted_url       text        default null,
  p_platit_la        timestamptz default null,
  p_perioada_start   timestamptz default null,
  p_perioada_end     timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_dealership uuid;
  v_sub        record;
  v_existenta  record;
  v_rezultat   jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'factura_de_abonament_din_semnal_stripe: doar service_role.'
      using errcode = '42501';
  end if;

  if p_stripe_invoice_id is null or trim(p_stripe_invoice_id) = '' then
    raise exception 'Semnalul Stripe fără id de factură nu poate fi oglindit.'
      using errcode = 'check_violation';
  end if;

  select dealership_id into v_dealership from public.profiles where id = p_user_id;
  if v_dealership is null then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'utilizatorul n-are încă firmă');
  end if;

  /* Actul care oglindeşte DEJA factura asta de la Stripe. Cheia e id-ul de la
     Stripe, nu luna: o plată întârziată vine în luna următoare. */
  select * into v_existenta
    from public.invoices
   where stripe_invoice_id = p_stripe_invoice_id and deleted_at is null;

  if found then
    -- Factura există ⇒ orice alarmă veche pe semnalul ăsta nu mai are obiect.
    update public.esecuri_facturare_abonament
       set rezolvat_la = now()
     where stripe_invoice_id = p_stripe_invoice_id and rezolvat_la is null;

    if p_platit_la is not null and v_existenta.paid_at is null then
      update public.invoices
         set paid_at = p_platit_la,
             payment_terms = 'Achitată',
             stripe_hosted_invoice_url = coalesce(p_hosted_url, stripe_hosted_invoice_url)
       where id = v_existenta.id;
      return jsonb_build_object('actiune', 'plata_notata',
                                'invoice_number', v_existenta.invoice_number);
    end if;
    return jsonb_build_object('actiune', 'deja_oglindita',
                              'invoice_number', v_existenta.invoice_number);
  end if;

  select s.* into v_sub
    from public.subscriptions s
   where s.dealership_id = v_dealership
   order by s.created_at desc limit 1;
  if not found then
    return jsonb_build_object('actiune', 'nimic', 'motiv', 'firma n-are rând de abonament');
  end if;

  /* Prima plată n-a reuşit NICIODATĂ: omul n-a intrat nicio zi în CRM, deci
     n-avem ce factura. Am datora TVA pentru un serviciu care nu s-a întâmplat. */
  if v_sub.status not in ('active', 'suspended') then
    return jsonb_build_object('actiune', 'nimic',
                              'motiv', 'abonamentul e „' || v_sub.status || '" — nu i s-a dat nicio zi de serviciu');
  end if;

  begin
    /* 🟥 Perioada vine de pe LINIA facturii Stripe, nu din rândul de abonament.
       La o reînnoire PICATĂ, rândul arată încă luna veche (Stripe nu împinge
       perioada dacă nu s-a plătit), dar hârtia pe care i-o trimitem e pentru
       luna nouă, cea pe care o consumă acum, în graţie. */
    v_rezultat := public._emite_factura_abonament(
      v_sub.id, null, p_stripe_invoice_id, p_hosted_url,
      p_perioada_start, p_perioada_end);
  exception when others then
    -- Lipsa de antet, lipsa seriei, perioada deja facturată: nimic din ce
    -- poate repara Stripe reîncercând. Spunem ce s-a întâmplat şi mergem mai
    -- departe, ca vestitorul să nu intre în buclă de trei zile.
    --
    -- 🟥 Dar ACUM lăsăm şi urmă. Un semnal repetat împrospătează rândul şi
    -- creşte numărătoarea; nu adaugă o linie nouă, ca alarma să nu devină
    -- zgomot.
    insert into public.esecuri_facturare_abonament
      (dealership_id, stripe_invoice_id, motiv, cod)
    values (v_dealership, p_stripe_invoice_id, sqlerrm, sqlstate)
    on conflict (stripe_invoice_id) do update
      set motiv       = excluded.motiv,
          cod         = excluded.cod,
          incercat_la = now(),
          incercari   = public.esecuri_facturare_abonament.incercari + 1,
          rezolvat_la = null;

    return jsonb_build_object('actiune', 'esec', 'motiv', sqlerrm, 'cod', sqlstate);
  end;

  -- A ieşit. Dacă exista o alarmă pe semnalul ăsta, se stinge singură.
  update public.esecuri_facturare_abonament
     set rezolvat_la = now()
   where stripe_invoice_id = p_stripe_invoice_id and rezolvat_la is null;

  /* Plata a intrat înainte să existe actul (calea obişnuită la reînnoirea
     reuşită): o notăm acum, peste ce a dedus compunerea din poza abonamentului. */
  if p_platit_la is not null then
    update public.invoices
       set paid_at = p_platit_la, payment_terms = 'Achitată'
     where id = (v_rezultat ->> 'invoice_id')::uuid;
  end if;

  return v_rezultat || jsonb_build_object('actiune', 'emisa');
end;
$function$;

revoke all on function public.factura_de_abonament_din_semnal_stripe(uuid, text, text, timestamptz, timestamptz, timestamptz)
  from public, anon, authenticated;


-- ── 5. `current_period_start` începe, în sfârşit, să se mişte ──────────────
/* Ca drumul de rezervă (butonul manual din panou) să spună adevărul de la
   prima plată reală încolo. Rândurile de azi NU se ating: toate sunt acordate
   (`motiv` gol) — nicio plată Stripe n-a trecut vreodată pe aici, deci n-avem
   de unde şti ce perioadă ar fi. Nu se ghiceşte. */
drop function if exists public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz, jsonb);

CREATE OR REPLACE FUNCTION public.sync_subscription_from_site(p_user_id uuid, p_plan text DEFAULT NULL::text, p_stripe_status text DEFAULT NULL::text, p_stripe_customer_id text DEFAULT NULL::text, p_stripe_subscription_id text DEFAULT NULL::text, p_period_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_billing_snapshot jsonb DEFAULT NULL::jsonb, p_period_start timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_status text;
  v_status_initial text;
  v_existing public.subscriptions%rowtype;
begin
  -- Lacătul dinăuntru. `auth.role()` spune cu ce cheie s-a intrat.
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'sync_subscription_from_site: doar service_role'
      using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;

  select dealership_id into v_dealership_id from public.profiles where id = p_user_id;
  if v_dealership_id is null then
    -- Utilizator fără dealer: nu inventăm unul. Provizionarea e treaba
    -- lui `provision_self_serve_dealership`, chemat separat de site.
    return null;
  end if;

  -- site (silver|gold|platinum) -> subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else null
  end;
  if v_plan_code is not null then
    select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  end if;

  -- stările Stripe -> stările CRM (vezi subscriptions_status_check)
  v_status := case lower(coalesce(p_stripe_status, ''))
    when 'active' then 'active'
    when 'trialing' then 'trial'
    -- A plătit ciclul trecut, cardul a picat la reînnoire: grația îl ține.
    when 'past_due' then 'suspended'
    when 'unpaid' then 'suspended'
    when 'paused' then 'suspended'
    -- 🟥 Prima plată n-a reușit NICIODATĂ. Până azi ajungea `suspended`, adică
    -- 37 de zile de acces gratuit. Nu e „suspendat", e „n-a început".
    when 'incomplete' then 'expired'
    when 'canceled' then 'cancelled'
    when 'incomplete_expired' then 'expired'
    else null
  end;

  select * into v_existing
    from public.subscriptions
   where dealership_id = v_dealership_id
   order by created_at desc
   limit 1;

  if v_existing.id is null then
    -- Fără plan cunoscut n-avem ce rând să scriem: `plan_id` e obligatoriu.
    if v_plan_id is null then
      return null;
    end if;

    /* Primul rând al firmei. Dacă starea NU e una în care știm că s-a plătit
       (`active`) sau că e o probă anume (`trial`), nu deschidem ușa: un
       abonament care se naște direct „suspendat" sau „anulat" înseamnă că
       n-am văzut niciodată o plată reușită.

       Se rezolvă aici, nu prin gardă: dacă am lăsa garda să arunce, RPC-ul ar
       da eroare, webhook-ul i-ar răspunde lui Stripe cu 500, iar Stripe ar
       reîncerca trei zile la rând o plată care nu are cum să reușească. */
    v_status_initial := case
      when coalesce(v_status, 'active') in ('active', 'trial') then coalesce(v_status, 'active')
      else 'expired'
    end;

    insert into public.subscriptions (
      dealership_id, plan_id, status, current_period_start, current_period_end,
      trial_ends_at, stripe_customer_id, stripe_subscription_id, activated_at,
      billing_snapshot, billing_snapshot_at, motiv
    ) values (
      v_dealership_id, v_plan_id, v_status_initial, coalesce(p_period_start, now()),
      /* 🟥 Aici scria `now() + interval '30 days'`. Adică: dacă Stripe nu ne-a
         spus până când e plătit, ne inventam noi o lună. Nu ghicim — fără
         termen primit, perioada se încheie ACUM și omul vede „expirat". */
      coalesce(p_period_end, now()),
      -- O probă trebuie să spună când se termină, altfel nu e o probă.
      case when v_status_initial = 'trial' then coalesce(p_period_end, now()) else null end,
      p_stripe_customer_id, p_stripe_subscription_id,
      case when v_status_initial = 'active' then now() else null end,
      p_billing_snapshot,
      case when p_billing_snapshot is not null then now() else null end,
      /* De unde vine dreptul de acces. Aici raspunsul e mereu acelasi: a
         raspuns casa de marcat. O perioada platita se factureaza, una acordata
         nu — de aceea motivul e o COLOANA, nu o ramura prin cod. */
      'plata'
    );
    return v_dealership_id;
  end if;

  /* Fiecare câmp se schimbă doar dacă am primit ceva pentru el. Un eveniment
     Stripe care nu spune nimic despre plan nu trebuie să șteargă planul.
     Aceeași regulă pentru poză: un eveniment fără poză (schimbare de stare,
     anulare) NU șterge poza de la ultima plată reușită. */
  update public.subscriptions
     set plan_id                = coalesce(v_plan_id, plan_id),
         status                 = coalesce(v_status, status),
         stripe_customer_id     = coalesce(p_stripe_customer_id, stripe_customer_id),
         stripe_subscription_id = coalesce(p_stripe_subscription_id, stripe_subscription_id),
         /* 🟥 Aici scria `coalesce(p_period_end, current_period_end)` — adică
            „pune data nouă peste cea veche". Măsurat 22 aug 2026, într-o
            tranzacție anulată: un dealer cu abonament acordat până pe 25
            septembrie care plătea pe site primea 21 septembrie. Plătea și
            rămânea cu MAI PUȚIN acces decât avea gratis.

            Două reguli acum, hotărâte de owner:

            1. Când o perioadă ACORDATĂ se transformă în una plătită, zilele
               dăruite și neconsumate se mută la coada perioadei plătite. Avea
               până pe 30 septembrie, cumpără pe 27 → ține până pe 30 octombrie,
               nu 27. Comparație: îți prelungești abonamentul la sală înainte să
               expire — zilele rămase nu se aruncă, se pun la capăt.
            2. La orice reînnoire obișnuită, data NU are voie să scadă. Butonul
               „Prelungește" din panou știe asta de mult (`GREATEST(now(), …)`);
               drumul plății de pe site n-o știa.

            `motiv` gol se citește ca „acordat": dacă rândul n-a trecut niciodată
            printr-o plată, n-avem de unde ști că a fost plătit. Repetarea
            aceluiași semnal Stripe nu adună de două ori — la al doilea apel
            `motiv` e deja „plata", deci intră pe ramura cu `greatest`, iar data
            din bază e deja cea mare. */
         /* 🟥 Aici NU se scria nimic. `current_period_start` se punea o
            singură dată, la naşterea rândului, şi rămânea acolo pentru
            totdeauna — în timp ce sfârşitul se împingea lună de lună. Aşa a
            ieşit pe hârtie „Abonament Platinum (22.03.2026 – 04.05.2027),
            1 LUNA × 519 lei": un an şi jumătate de serviciu la preţul unei luni.

            Regula e aceeaşi ca la sfârşit: data nu are voie să scadă. Un
            semnal Stripe întârziat, sosit după unul mai nou, n-are voie să
            dea ceasul înapoi. */
         current_period_start   = case
                                    when p_period_start is null then current_period_start
                                    when current_period_start is null then p_period_start
                                    else greatest(p_period_start, current_period_start)
                                  end,
         current_period_end     = case
                                    when p_period_end is null then current_period_end
                                    when coalesce(motiv, 'acordat') = 'acordat'
                                     and current_period_end > now()
                                      then p_period_end + (current_period_end - now())
                                    else greatest(p_period_end, current_period_end)
                                  end,
         trial_ends_at          = case
                                    when v_status = 'trial'
                                      then coalesce(p_period_end, trial_ends_at)
                                    else trial_ends_at
                                  end,
         billing_snapshot       = coalesce(p_billing_snapshot, billing_snapshot),
         billing_snapshot_at    = case
                                    when p_billing_snapshot is not null then now()
                                    else billing_snapshot_at
                                  end,
         activated_at           = case
                                    when v_status = 'active' and activated_at is null then now()
                                    else activated_at
                                  end,
         cancelled_at           = case
                                    when v_status = 'cancelled' then coalesce(cancelled_at, now())
                                    else cancelled_at
                                  end,
         /* Pe ce CALE a intrat dreptul de acces. Cand Stripe tine abonamentul
            si el e viu, calea e plata — chiar daca randul a inceput ca o
            acordare manuala si omul a platit ulterior. Fara asta, perioada
            platita ar ramane etichetata „acordat" si n-ar fi facturata.
            Altfel se lasa neatins: un eveniment care nu spune nimic nu
            schimba nimic. */
         motiv                  = case
                                    when p_stripe_subscription_id is not null
                                     and v_status in ('active', 'trial')
                                      then 'plata'
                                    else motiv
                                  end,
         updated_at             = now()
   where id = v_existing.id;

  return v_dealership_id;
end;
$function$;

revoke all on function public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz, jsonb, timestamptz)
  from public, anon, authenticated;


-- ── 6. Indicele vechi pleacă: număra LUNA EMITERII, nu luna prestată ───────
/* 🟥 Măsurat 23 aug 2026, într-o tranzacţie anulată. Cu indicele vechi în
   picioare, o factură pentru octombrie emisă în aceeaşi lună calendaristică
   în care fusese oglindită cea pentru septembrie era respinsă de BAZĂ:

       duplicate key value violates unique constraint „uq_factura_abonament_pe_luna"

   Adică: dacă semnalul lui Stripe pentru septembrie întârzia şi ajungea pe 2
   octombrie, factura lui octombrie NU se mai putea emite deloc. Nu amânată —
   pierdută, cu alarmă în „facturi de abonament neemise" şi nimeni care să ştie
   de ce. Regula bună nu e „o factură pe lună de calendar", ci „o factură pe
   ciclu prestat". */
drop index if exists public.uq_factura_abonament_pe_luna;

/* Şi ca perioada să nu poată lipsi de pe un act de abonament nou. `not valid`:
   cele 6 facturi de probă de dinaintea zilei de azi rămân neatinse — nu se
   ghiceşte ce perioadă acopereau. Regula se impune de la intrarea următoare. */
alter table public.invoices
  drop constraint if exists invoices_abonamentul_isi_spune_perioada;
alter table public.invoices
  add constraint invoices_abonamentul_isi_spune_perioada
  check (
    subscription_id is null
    or invoice_type <> 'standard'
    or service_period_start is not null
  ) not valid;
