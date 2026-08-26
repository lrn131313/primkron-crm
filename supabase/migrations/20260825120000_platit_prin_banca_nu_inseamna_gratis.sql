/* 🟥 Un abonament plătit prin bancă nu e o probă gratuită.
 *
 * Ce se vede: dealerul aduce banii prin ordin de plată, dar în „Facturi
 * abonamente" nu apare — sau apare și cere să i se emită factură pe prețul din
 * raft. Iar dacă cineva îi prelungește accesul din panou, dispare de tot.
 *
 * Cauza: baza cunoștea doar două drumuri către un abonament — „acordat" (i-am
 * dat noi, gratis) și „plata" (a răspuns Stripe). Cine plătește prin bancă nu
 * încape în niciunul, așa că ajungea etichetat „acordat", adică gratis.
 *
 * Ce face migrarea:
 *   1. `acorda_plan` primește al treilea cuvânt, „transfer";
 *   2. `_compune_factura_abonament` refuză să compună pe „acordat" și pe gol;
 *   3. `admin_facturile_abonamentelor` nu mai arată probele gratuite;
 *   4. `admin_extend_subscription` nu mai rescrie calea când mută data.
 *
 * Pentru dealer: cine plătește primește factură, cine e în probă nu primește,
 * și niciunul dintre cele două nu se transformă în celălalt din greșeală.
 */

/* Lista cuvintelor, ținută de bază — nu doar de funcție.
 *
 * O regulă care trăiește doar în funcție e o sugestie pentru cine intră pe ușa
 * din față: un `update` scris de mână, un script de import sau o migrare
 * viitoare ar putea scrie orice în rubrica asta. Lacătul stă pe MASĂ.
 *
 * Constrângerea exista deja în bază, dar nu avea sursă în depozit — se născuse
 * dintr-o migrare care n-a fost scrisă. De azi are.
 */
alter table public.subscriptions drop constraint if exists subscriptions_motiv_check;
alter table public.subscriptions add constraint subscriptions_motiv_check
  check (motiv = any (array['plata'::text, 'acordat'::text, 'transfer'::text]));

comment on column public.subscriptions.motiv is
  'Pe ce cale a intrat firma la abonament: „plata" = a răspuns Stripe · „transfer" = plătește prin bancă, factura se face cu mâna · „acordat" = i-am dat noi acces gratuit · gol = nu se știe, nu se facturează.';

CREATE OR REPLACE FUNCTION public.acorda_plan(p_user_id uuid, p_plan_code text, p_pana_la timestamptz, p_motiv text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_apelant       uuid;
  v_plan_id       uuid;
  v_plan_nume     text;
  v_dealership_id uuid;
  v_sub_id        uuid;
  v_email         text;
  v_nume          text;
  v_existent      uuid;
  v_cui           text;
  v_denumire      text;
  v_firma_noua    boolean := false;
BEGIN
  IF p_motiv NOT IN ('plata', 'acordat', 'transfer') THEN
    RAISE EXCEPTION 'Motiv necunoscut: %. Se accepta „plata", „acordat" sau „transfer".', p_motiv;
  END IF;

  v_apelant := auth.uid();

  /* Cine are voie, dupa motiv:
       - „acordat" = decizia unui OM din Primkron ⇒ trebuie sa fie saas_admin;
       - „plata"   = a raspuns casa de marcat ⇒ trebuie sa FIE `service_role`.

     🟥 Aici scria „ai voie daca `auth.uid()` e gol". Anonimul are si el
     `auth.uid()` gol — deci conditia era adevarata si pentru internet. Se cere
     dovada pozitiva, nu absenta unui om. */
  /* „transfer" e tot decizia unui OM din Primkron — el a văzut extrasul de
     cont, nu un program. Deci trece pe aceeași ușă ca „acordat". */
  IF p_motiv IN ('acordat', 'transfer') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = v_apelant AND role = 'saas_admin'
    ) THEN
      RAISE EXCEPTION 'Acces interzis: doar staff Primkron poate acorda un plan.';
    END IF;
  ELSE
    IF coalesce(auth.role(), '') <> 'service_role' THEN
      RAISE EXCEPTION 'Motivul „plata" se scrie doar de pe server (service_role).';
    END IF;
  END IF;

  IF p_pana_la IS NULL OR p_pana_la <= now() THEN
    RAISE EXCEPTION 'Data pana la care e valabil planul trebuie sa fie in viitor.';
  END IF;
  IF p_pana_la > now() + interval '10 years' THEN
    RAISE EXCEPTION 'Data pana la care e valabil planul e nefiresc de departe.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('acorda_plan:' || p_user_id::text));

  SELECT id, name INTO v_plan_id, v_plan_nume
  FROM public.subscription_plans
  WHERE code::text = p_plan_code AND is_active = true
  LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inexistent sau inactiv: %', p_plan_code;
  END IF;

  SELECT p.dealership_id, p.email, p.full_name, p.cui_firma, p.denumire_firma
  INTO v_dealership_id, v_email, v_nume, v_cui, v_denumire
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu exista sau nu are fisa: %', p_user_id;
  END IF;

  /* Firma se naste AICI, in clipa in care omul primeste un plan. Pana atunci a
     fost lead, si lead-ul ramane lead orice s-ar intampla.

     🟥 Se naste cu CUI-ul LUI, sau nu se naste deloc.

     Pana pe 14 aug 2026, aici se inventa un cod de forma „provizoriu + id-ul
     omului", iar denumirea devenea „Companie noua". Amandoua ARATAU ca niste
     raspunsuri, si de-aia omul trecea peste rubrici la configurare — apoi ele
     se tipareau pe contracte. Din 13 aug, o poarta din baza (`chk_cui_forma`)
     nici nu le-ar mai lasa sa intre: ramura asta ar fi picat cu eroare de
     verificare la primul lead activat din panou.

     Acum se citeste identitatea de pe FISA lui, scrisa la inregistrare. Daca
     lipseste, functia REFUZA cu un cod pe care panoul stie sa-l traduca —
     acelasi contract ca la nasterea prin plata (`provision_self_serve_
     dealership`), ca sa nu existe doua adevaruri despre ce e o firma valida. */
  IF v_dealership_id IS NULL THEN
    v_cui := nullif(btrim(coalesce(v_cui, '')), '');
    v_denumire := nullif(btrim(coalesce(v_denumire, '')), '');

    IF v_cui IS NULL THEN
      RAISE EXCEPTION 'Omul nu are CUI pe fisa; nu se poate naste o firma fara CUI.'
        USING errcode = 'PK001';
    END IF;
    IF v_cui !~ '^(RO)?[0-9]{2,10}$' THEN
      RAISE EXCEPTION 'CUI-ul de pe fisa nu are forma unui CUI: %', v_cui
        USING errcode = 'PK001';
    END IF;
    IF v_denumire IS NULL THEN
      RAISE EXCEPTION 'Omul nu are denumirea firmei pe fisa.'
        USING errcode = 'PK003';
    END IF;

    /* Un dealership pe un CUI, comparat pe CIFRE. Lacatul adevarat e indexul
       unic de pe `public.cui_cifre(cui)`; intrebarea de aici e doar ca sa dam
       un raspuns omenesc in loc de „duplicate key". */
    SELECT d.id INTO v_existent
    FROM public.dealerships d
    WHERE public.cui_cifre(d.cui) = public.cui_cifre(v_cui)
    LIMIT 1;

    IF v_existent IS NOT NULL THEN
      RAISE EXCEPTION 'CUI-ul % apartine deja unei firme cu cont.', v_cui
        USING errcode = 'PK002';
    END IF;

    INSERT INTO public.dealerships (company_name, email, cui, is_active)
    VALUES (v_denumire, v_email, v_cui, false)
    RETURNING id INTO v_dealership_id;
    v_firma_noua := true;

    UPDATE public.profiles SET dealership_id = v_dealership_id WHERE id = p_user_id;

    INSERT INTO public.user_roles (user_id, role)
    VALUES (p_user_id, 'owner')
    ON CONFLICT (user_id, role) DO NOTHING;

    INSERT INTO public.onboarding_progress (dealership_id)
    VALUES (v_dealership_id)
    ON CONFLICT (dealership_id) DO NOTHING;
  END IF;

  SELECT id INTO v_existent
  FROM public.subscriptions
  WHERE dealership_id = v_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  LIMIT 1;

  IF v_existent IS NOT NULL THEN
    RAISE EXCEPTION 'Firma are deja un abonament viu (%). Pentru prelungire se foloseste alta cale.', v_existent;
  END IF;

  UPDATE public.subscriptions
  SET status = 'expired', updated_at = now()
  WHERE dealership_id = v_dealership_id
    AND status NOT IN ('expired', 'cancelled');

  INSERT INTO public.subscriptions (
    dealership_id, plan_id, status,
    current_period_start, current_period_end,
    activated_at, motiv
  ) VALUES (
    v_dealership_id, v_plan_id, 'active',
    now(), p_pana_la,
    now(), p_motiv
  )
  RETURNING id INTO v_sub_id;

  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_apelant, 'acorda_plan', 'subscription', v_sub_id::text, v_plan_nume,
    jsonb_build_object(
      'dealership_id', v_dealership_id,
      'user_id', p_user_id,
      'plan_code', p_plan_code,
      'pana_la', p_pana_la,
      'motiv', p_motiv,
      'firma_creata_acum', v_firma_noua
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'dealership_id', v_dealership_id,
    'plan_code', p_plan_code,
    'pana_la', p_pana_la,
    'motiv', p_motiv,
    'firma_creata_acum', v_firma_noua
  );
END;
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
  elsif v_ab.motiv is null then
    v_problema :=
      'Nu se știe pe ce cale a intrat firma asta la abonament: n-are nici plată prin Stripe, nici o cale scrisă în panou. Alege întâi dacă e probă gratuită sau firmă care plătește prin bancă.';
    v_cod  := 'check_violation';
    v_hint := 'Fișa dealerului → Plan și facturare. Rândurile intrate înainte de 25 aug 2026 n-au calea scrisă.';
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
  end if;

  v_baza := coalesce(p_baza, v_ab.price_ron);
  v_tva  := coalesce(p_tva,  round(v_baza * 0.21, 2));

  if v_problema is null and v_baza <= 0 then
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

CREATE OR REPLACE FUNCTION public.admin_facturile_abonamentelor()
 RETURNS TABLE(subscription_id uuid, dealer text, plan text, baza_ron numeric, tva_ron numeric, total_ron numeric, cota_tva numeric, perioada_start date, perioada_end date, invoice_id uuid, invoice_number text, anaf_status text, emisa_la date, scadenta date, platita boolean, link_de_plata text, problema text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
 SET "TimeZone" TO 'Europe/Bucharest'
AS $function$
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
       /* Probele date gratuit din panou nu sunt „de facturat" — sunt normale.
          Dacă ar apărea aici cu semn de alarmă, ecranul ar striga la fiecare
          probă dată, iar alarma care sună mereu nu mai e ascultată de nimeni.
          Poarta adevărată rămâne în `_compune_factura_abonament`: dacă cineva
          cere totuși factura unei probe pe drumul direct, e refuzat acolo. */
       and coalesce(s.motiv, '') <> 'acordat'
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

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(p_dealership_id uuid, p_days integer DEFAULT NULL::integer, p_end_date timestamptz DEFAULT NULL::timestamptz)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_caller_id  UUID;
  v_sub_id     UUID;
  v_new_end    TIMESTAMPTZ;
  v_old_end    TIMESTAMPTZ;
  v_old_status TEXT;
  v_old_motiv  TEXT;
  v_new_motiv  TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate extinde abonamente.';
  END IF;

  -- Validate params
  IF p_days IS NULL AND p_end_date IS NULL THEN
    RAISE EXCEPTION 'Trebuie specificat p_days sau p_end_date.';
  END IF;
  IF p_days IS NOT NULL AND (p_days < 1 OR p_days > 3650) THEN
    RAISE EXCEPTION 'p_days trebuie să fie între 1 și 3650.';
  END IF;
  IF p_end_date IS NOT NULL AND p_end_date < now() THEN
    RAISE EXCEPTION 'p_end_date trebuie să fie în viitor.';
  END IF;

  -- Find the most recent subscription for this dealership
  SELECT id, current_period_end, status, motiv
  INTO v_sub_id, v_old_end, v_old_status, v_old_motiv
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'Dealership-ul nu are niciun abonament.';
  END IF;

  -- Calculate new end date
  IF p_end_date IS NOT NULL THEN
    v_new_end := p_end_date;
  ELSE
    -- Extend from max(now, old_end) to avoid shrinking if already expired
    v_new_end := GREATEST(now(), v_old_end) + (p_days || ' days')::INTERVAL;
  END IF;

  /* 🟥 Prelungirea mută DATA, nu schimbă felul în care omul plătește.

     Până azi, rândul fără Stripe primea aici eticheta „acordat" — adică
     „gratis". Un dealer care plătește prin bancă tot n-are Stripe, deci prima
     prelungire l-ar fi trecut în rândul celor cărora le-am dat gratuit, iar
     lista de facturat l-ar fi pierdut: firma plătește în continuare, dar
     nimeni nu-i mai emite factură. E ca și cum, prelungind contractul unui
     chiriaș, i-ai șterge din registru faptul că plătește chirie.

     Calea se scrie o singură dată, acolo unde se știe: la acordare
     (`acorda_plan`) sau la semnalul de plată (`sync_subscription_from_site`).
     Aici nu se ghicește; ce e gol rămâne gol și se vede ca atare. */
  UPDATE public.subscriptions
  SET
    current_period_end = v_new_end,
    status             = 'active',   -- reactivate if expired
    updated_at         = now()
  WHERE id = v_sub_id
  RETURNING motiv INTO v_new_motiv;

  -- Note: trigger trg_sync_dealership_active_status automatically sets is_active = true

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'extend_subscription',
    'subscription',
    v_sub_id::TEXT,
    p_dealership_id::TEXT,
    jsonb_build_object(
      'dealership_id', p_dealership_id,
      'old_end', v_old_end,
      'new_end', v_new_end,
      'old_status', v_old_status,
      'old_motiv', v_old_motiv,
      'new_motiv', v_new_motiv,
      'p_days', p_days,
      'p_end_date', p_end_date
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'new_end', v_new_end,
    'motiv', v_new_motiv,
    'dealership_id', p_dealership_id
  );
END;
$function$;
