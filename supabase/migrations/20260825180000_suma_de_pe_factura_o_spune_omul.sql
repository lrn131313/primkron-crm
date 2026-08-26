/* 🟥 Suma de pe factură o poate spune omul care a văzut extrasul.
 *
 * Ce se vedea: un dealer adus la ușă și convins cu 350 de lei în loc de 414
 * primea o factură pe 414. Prețul negociat n-avea unde să stea — el trăiește
 * doar pe plan, în `subscription_plans.price_ron`, același pentru toți.
 *
 * Cauza: butonul de generare nu putea trimite nicio sumă. `_compune_factura_
 * abonament` știa să primească una (de la semnalul Stripe), dar drumul din
 * panou n-o ducea mai departe.
 *
 * Ce face migrarea:
 *   1. `admin_genereaza_factura_abonament` și `admin_previzualizeaza_...`
 *      primesc `p_baza` și `p_tva` și le duc până jos. Gol = prețul planului,
 *      exact ca până acum;
 *   2. baza capătă lista cotelor legale, iar compunerea refuză o cotă care nu
 *      există în Codul fiscal — fiindcă de azi TVA-ul se poate scrie de mână,
 *      iar o tastă greșită ar fi tipărit „14,29%" pe un act fiscal;
 *   3. previzualizarea spune și CE FEL de problemă are, ca ecranul de tipărire
 *      să nu ghicească.
 *
 * Pentru dealer: pe hârtie scrie suma pe care chiar a plătit-o.
 */

/* Cotele de TVA scrise în lege — oglinda SQL a lui `COTE_TVA` din
 * `src/lib/fiscal/cotaTva.ts`, ținute față în față de o probă.
 *
 * 21% standard și 11% redusă sunt în vigoare (Legea 141/2025, de la 1 august
 * 2025). Cele istorice rămân fiindcă o factură nu se recalculează niciodată
 * retroactiv: aceeași bază conține legitim acte la 19% și la 21%, iar o
 * corecție pe o perioadă veche trebuie să poată purta cota de atunci.
 *
 * De ce în bază, nu doar în TypeScript: regula trebuie să țină și pe drumul pe
 * care ecranul nu-l atinge — un `update` scris de mână, un import, o migrare.
 */
create or replace function public.cotele_tva_legale()
returns table (cota numeric)
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select unnest(array[21, 11, 19, 9, 5, 0]::numeric[])
$function$;

CREATE OR REPLACE FUNCTION public._compune_factura_abonament(p_subscription_id uuid, p_perioada_start timestamptz DEFAULT NULL::timestamptz, p_perioada_end timestamptz DEFAULT NULL::timestamptz, p_baza numeric DEFAULT NULL::numeric, p_tva numeric DEFAULT NULL::numeric, p_moneda text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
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
  v_moneda    text;
  v_cod       text;
  v_fel       text;
  v_hint      text;
begin
  if not (public.has_role(auth.uid(), 'saas_admin'::app_role)
          or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Doar staff-ul Primkron poate compune facturi de abonament.'
      using errcode = '42501';
  end if;

  select s.id, s.status, s.billing_snapshot as poza, s.billing_snapshot_at, s.activated_at,
         s.current_period_start, s.current_period_end, s.motiv,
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

  /* 🟥 Pe ce CALE a intrat firma la abonament — întrebat înaintea banilor.
     Trei drumuri, trei cuvinte în `subscriptions.motiv`:

       „acordat"  — i-am dat noi acces, gratis, din panou. Nu s-a încasat nimic.
       „transfer" — plătește, dar prin bancă: nu trece prin Stripe, deci suma
                    și perioada le spune omul care a văzut extrasul.
       „plata"    — a răspuns casa de marcat (Stripe), cu sumele lui.

     🟥 O factură fiscală pe un serviciu dat GRATIS ar cere TVA la stat pentru
     bani care n-au intrat niciodată în casă. E ca și cum ai da bon de casă
     cuiva pe care l-ai servit din prietenie: statul îți cere partea lui pe o
     vânzare care n-a existat.

     Cuvântul gol nu se citește „e de la noi" și nici „plătește" — se citește
     „nu știu", iar pe „nu știu" nu se taie un număr de factură. */
  if coalesce(v_ab.motiv, '') = 'acordat' then
    v_problema :=
      'Abonamentul e o probă dată de noi din panou — nimeni n-a plătit pentru el, deci nu are ce factură să aibă. Dacă între timp firma a început să plătească prin bancă, schimbă-i calea pe „transfer" din fișa dealerului.';
    v_cod  := 'check_violation';
    v_hint := 'Fișa dealerului → Plan și facturare. Calea „acordat" înseamnă acces dat gratuit, fără plată.';
    v_fel  := 'cale';
  elsif v_ab.motiv is null then
    v_problema :=
      'Nu se știe pe ce cale a intrat firma asta la abonament: n-are nici plată prin Stripe, nici o cale scrisă în panou. Alege întâi dacă e probă gratuită sau firmă care plătește prin bancă.';
    v_cod  := 'check_violation';
    v_hint := 'Fișa dealerului → Plan și facturare. Rândurile intrate înainte de 25 aug 2026 n-au calea scrisă.';
    v_fel  := 'cale';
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
  /* 🟥 Moneda se verifică ÎNAINTE de bani, altfel 129 de euro s-ar scrie „129
     lei" pe un act românesc. Stripe are un singur preţ, în lei, pentru fiecare
     plan — dar preţurile se mai schimbă, iar un act nu se poate lua înapoi.
     `null` = butonul manual din panou, unde nu vine nimic de la Stripe. */
  v_moneda := upper(coalesce(p_moneda, 'RON'));
  if v_problema is null and v_moneda <> 'RON' then
    v_problema := format(
      'Stripe a încasat în %s, dar factura noastră se scrie în lei. Nu se preface o monedă în alta pe un act fiscal — se verifică prețul din Stripe.',
      v_moneda);
    v_cod := 'check_violation';
    v_fel := 'moneda';
  end if;

  v_baza := coalesce(p_baza, v_ab.price_ron);
  v_tva  := coalesce(p_tva,  round(v_baza * 0.21, 2));

  if v_problema is null and v_baza <= 0 then
    v_problema := format(
      'Suma încasată de Stripe e %s lei. Nu se emite o factură fiscală pe zero sau pe minus — o probă gratuită nu se facturează, iar un credit se stornează, nu se facturează.',
      v_baza);
    v_cod := 'check_violation';
    v_fel := 'bani';
  end if;

  /* Un client român, plătitor de TVA, nu poate primi o factură cu TVA zero.
     Dacă Stripe n-a pus cota, s-a stricat ceva la configurarea ei — vezi
     `web/src/lib/stripe-tva.ts`. Mai bine o alarmă decât un act greşit. */
  if v_problema is null and v_tva <= 0 then
    v_problema := format(
      'Stripe a încasat %s lei FĂRĂ TVA. Cota de %s%% nu s-a aplicat — se verifică `cotaDeTva` înainte de a tăia un număr.',
      v_baza, public.cota_tva_standard());
    v_cod := 'check_violation';
    v_fel := 'tva';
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

  /* 🟥 Cota care iese din cele două sume trebuie să EXISTE în lege.
     De când suma și TVA-ul se pot scrie de mână în panou, o tastă greșită
     (350 lei bază, 50 lei TVA) dă 14,29% — un procent care nu există în Codul
     fiscal. Până azi nimic nu-l oprea: se tipărea pe act și pleca așa la ANAF.
     E ca o etichetă de preț cu o monedă care nu se bate nicăieri.
     Rotunjirile lui Stripe nu cad aici: ce e la o șchioapă de cota standard a
     fost deja mutat pe ea, mai sus. */
  if v_problema is null and not exists (
    select 1 from public.cotele_tva_legale() l where l.cota = v_cota
  ) then
    v_problema := format(
      'Din %s lei bază și %s lei TVA iese o cotă de %s%%, care nu există în Codul fiscal. Verifică sumele — cotele scrise în lege sunt %s.',
      v_baza, v_tva, v_cota,
      (select string_agg(l.cota::text || '%', ', ' order by l.cota desc) from public.cotele_tva_legale() l));
    v_cod  := 'check_violation';
    v_fel  := 'tva';
    v_hint := 'Suma fără TVA plus 21% dă cota standard. Dacă suma încasată era CU TVA inclus, bifează asta în fereastră.';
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
    v_fel := coalesce(v_fel, 'perioada');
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
    v_fel := coalesce(v_fel, 'ritm');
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
    v_fel  := 'perioada';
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
       else jsonb_build_object('problema', v_problema, 'cod', v_cod, 'hint', v_hint, 'fel', v_fel)
     end;
end;
$function$;

/* Semnătura crește cu două rubrici, deci se șterge întâi. */
drop function if exists public.admin_genereaza_factura_abonament(uuid, date, date);
CREATE OR REPLACE FUNCTION public.admin_genereaza_factura_abonament(p_subscription_id uuid, p_de_la date DEFAULT NULL::date, p_pana_la date DEFAULT NULL::date, p_baza numeric DEFAULT NULL::numeric, p_tva numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
declare
  v_start timestamptz;
  v_end   timestamptz;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate genera facturi de abonament.'
      using errcode = '42501';
  end if;

  /* Ori amândouă, ori niciuna: o jumătate de perioadă ar cădea pe coloana
     veche pentru cealaltă jumătate, adică fix amestecul din care s-a născut
     „22.03.2026 – 04.05.2027". */
  if (p_de_la is null) <> (p_pana_la is null) then
    raise exception 'Perioada se dă întreagă: și prima, și ultima zi prestată.'
      using errcode = 'check_violation';
  end if;

  /* Aceeași regulă ca la perioadă: ori amândouă, ori niciuna. O bază fără TVA
     ar lăsa taxa pe seama unei socoteli implicite, iar omul care a scris doar
     un număr n-ar ști care. Gol de tot = prețul din raft al planului. */
  if (p_baza is null) <> (p_tva is null) then
    raise exception 'Suma se dă întreagă: și cât e fără TVA, și cât e TVA-ul.'
      using errcode = 'check_violation';
  end if;

  if p_de_la is not null then
    if p_pana_la < p_de_la then
      raise exception 'Ultima zi prestată (%) e înaintea primei (%).',
        to_char(p_pana_la, 'DD.MM.YYYY'), to_char(p_de_la, 'DD.MM.YYYY')
        using errcode = 'check_violation';
    end if;
    v_start := p_de_la::timestamptz;
    -- +1 zi: înăuntru capătul e EXCLUS, ca la Stripe. Pe hârtie se scade la loc.
    v_end   := (p_pana_la + 1)::timestamptz;
  end if;

  return public._emite_factura_abonament(
    p_subscription_id, auth.uid(), null, null, v_start, v_end, p_baza, p_tva);
end;
$function$;

drop function if exists public.admin_previzualizeaza_factura_abonament(uuid, date, date);
CREATE OR REPLACE FUNCTION public.admin_previzualizeaza_factura_abonament(p_subscription_id uuid, p_de_la date DEFAULT NULL::date, p_pana_la date DEFAULT NULL::date, p_baza numeric DEFAULT NULL::numeric, p_tva numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
declare
  v_platforma record;
  v_cont      jsonb;
  v_date      jsonb;
  v_sigla     text;
  v_start     timestamptz;
  v_end       timestamptz;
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

  -- Aceeaşi socoteală ca la buton. Scrisă de două ori ar fi însemnat două
  -- adevăruri; scrisă aşa, ce vezi e ce se emite.
  if (p_de_la is not null) and (p_pana_la is not null) and (p_pana_la >= p_de_la) then
    v_start := p_de_la::timestamptz;
    v_end   := (p_pana_la + 1)::timestamptz;
  end if;

  -- FĂRĂ garda de antet: previzualizarea arată golurile ca spaţii de completat.
  -- Garda rămâne doar pe emitere, unde numărul e ireversibil.
  v_cont := v_platforma.bank_accounts -> 0;
  v_date := public._compune_factura_abonament(p_subscription_id, v_start, v_end, p_baza, p_tva);

  /* Nu se desenează o foaie pe care emiterea o va refuza. Se spune de ce, cu
     acelaşi text pe care l-ar da butonul. */
  if v_date ? 'problema' then
    return jsonb_build_object(
      'problema', v_date ->> 'problema',
      'hint',     v_date ->> 'hint',
      'fel',      v_date ->> 'fel');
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
  -- Lista ÎNTREAGĂ, ca pe factura emisă.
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
  -- Unitatea şi cota vin de la compunere, ca pe actul emis.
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
