-- Cererea GDPR de ştergere nu e butonul „Şterge".
--
-- ## De ce o funcţie separată
--
-- Butonul „Şterge" de pe fişa clientului înseamnă „nu-l mai vreau în CRM" şi e
-- oprit de actele din spate. Cererea unui om de a-i fi şterse datele
-- (Regulament UE 679/2016, art. 17) e altceva: ea lucrează **pe felii** — art.
-- 17 alin. (3) spune „în măsura în care", nu „tot sau nimic".
--
-- Aşezarea pe felii e hotărâtă în specul din 17 august
-- (`docs/superpowers/specs/2026-08-17-ce-inseamna-sterge-design.md`, clasa C),
-- ieşită din patru cercetări paralele pe lege RO + GDPR. Aici se scrie o
-- singură dată, în bază, ca să nu se despartă de ecran.
--
-- ## Ce face funcţia asta
--
-- **Nu şterge nimic. Nu schimbă nimic.** Numără şi spune, pentru un client
-- anume: ce ar pleca, ce s-ar anonimiza (fapta rămâne, omul dispare din ea) şi
-- ce rămâne neatins, cu motivul scris.
--
-- Comparaţie: înainte să scoţi un dosar din arhivă, faci lista a ce e în el şi
-- pui pe fiecare hârtie un bileţel — „se aruncă", „se şterge numele", „rămâne,
-- că e act contabil". Abia apoi se atinge ceva.
--
-- ## Probat pe baza reală (22 aug 2026, clientul Andrei Munteanu)
--
--   9 rezervări + 2 test drive-uri + 1 discuţie → pleacă
--   123 de intrări de jurnal + fişa lui         → se anonimizează (are 2 facturi)
--   2 facturi + 1 vânzare + 1 lead cu vânzare   → rămân
--
-- Controale negative: clientul altei firme → `42501 customer not found`;
-- fără jeton → `42501 Unauthorized: no dealership`; `anon` → HTTP 401 / 42501.
--
-- ## 🟥 Ce NU poate hotărî singură
--
-- `customer_documents` — actele încărcate pe client. Unele sunt acte de
-- cunoaştere a clientelei (numerar ≥ 10.000 EUR, L. 129/2019 art. 21, 5 ani),
-- altele nu. Coloana `crm_document_type` e GOALĂ pe toate rândurile din bază
-- (măsurat 22 aug 2026), deci nu se poate deosebi automat. Iese cu „de citit cu
-- ochii", nu se strecoară într-o felie.

create or replace function public.cererea_gdpr_ce_ar_pleca(p_customer_id uuid)
returns table (
  felie    text,
  masa     text,
  cate     integer,
  hotarare text,
  temei    text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_dealership uuid;
  v_al_clientului uuid;
  v_are_acte boolean;
begin
  select p.dealership_id into v_dealership from public.profiles p where p.id = auth.uid();
  if v_dealership is null then
    raise exception 'Unauthorized: no dealership' using errcode = '42501';
  end if;

  select c.dealership_id into v_al_clientului
    from public.customers c where c.id = p_customer_id;
  if v_al_clientului is null or v_al_clientului <> v_dealership then
    raise exception 'customer not found' using errcode = '42501';
  end if;

  -- Are în spate fapte contabile? De asta atârnă soarta fişei lui.
  select exists (
    select 1 from public.invoices f where f.customer_id = p_customer_id and f.deleted_at is null
    union all
    select 1 from public.contracts k where k.customer_id = p_customer_id
  ) into v_are_acte;

  return query
  -- ── SE ŞTERGE ────────────────────────────────────────────────────────────
  select 'Marketing şi consimţământ'::text, 'customers (rubrici)'::text,
         (select count(*)::int from public.customers c
           where c.id = p_customer_id
             and (c.marketing_consent is true or c.marketing_consent_date is not null
                  or c.marketing_consent_channels is not null)),
         'se şterge'::text,
         'Consimţământ retras — art. 17 alin. (1) lit. b)'::text
  union all
  select 'Notiţe comerciale', 'customer_notes',
         (select count(*)::int from public.customer_notes n where n.customer_id = p_customer_id),
         'se şterge', 'Nu ţine niciun act în spate'
  union all
  select 'Istoricul discuţiilor', 'communication_logs',
         (select count(*)::int from public.communication_logs l where l.customer_id = p_customer_id),
         'se şterge', 'Nu ţine niciun act în spate'
  union all
  select 'Rezervări de maşină', 'car_reservations',
         (select count(*)::int from public.car_reservations r where r.customer_id = p_customer_id),
         'se şterge', 'Interes comercial trecut, fără urmare contabilă'
  union all
  -- Test drive-ul pleacă doar dacă n-a ieşit un acord din el. Acordul e
  -- contract semnat; contractul rămâne, iar plimbarea e dovada din spatele lui.
  select 'Test drive fără acord', 'test_drives',
         (select count(*)::int from public.test_drives t
           where t.customer_id = p_customer_id
             and not exists (select 1 from public.contracts k where k.test_drive_id = t.id)),
         'se şterge', 'Nu s-a semnat nicio hârtie pe plimbarea asta'
  union all
  select 'Test drive CU acord semnat', 'test_drives',
         (select count(*)::int from public.test_drives t
           where t.customer_id = p_customer_id
             and exists (select 1 from public.contracts k where k.test_drive_id = t.id)),
         'rămâne', 'E dovada din spatele unui contract — art. 17 alin. (3) lit. b)'
  union all
  -- Un lead din care a ieşit o vânzare e originea unui act. Restul pleacă.
  select 'Lead-uri fără vânzare', 'sales_pipeline',
         (select count(*)::int from public.sales_pipeline sp
           where sp.customer_id = p_customer_id
             and not exists (select 1 from public.sales s where s.pipeline_deal_id = sp.id)),
         'se şterge', 'N-a produs niciun act'
  union all
  select 'Lead-uri din care a ieşit o vânzare', 'sales_pipeline',
         (select count(*)::int from public.sales_pipeline sp
           where sp.customer_id = p_customer_id
             and exists (select 1 from public.sales s where s.pipeline_deal_id = sp.id)),
         'rămâne', 'Spune din ce a ieşit un act contabil'

  -- ── SE ANONIMIZEAZĂ ──────────────────────────────────────────────────────
  union all
  select 'Jurnalul de activitate', 'activity_log',
         (select count(*)::int from public.activity_log a where a.customer_id = p_customer_id),
         'se anonimizează', 'Fapta rămâne (cine, ce, când), numele omului iese'
  union all
  select 'Fişa clientului', 'customers',
         (select count(*)::int from public.customers c where c.id = p_customer_id),
         case when v_are_acte then 'se anonimizează' else 'se şterge' end,
         case when v_are_acte
              then 'Are acte în spate: numele, CNP-ul, actul de identitate, adresa şi IBAN-ul ies; rândul rămâne ca să nu rupă facturile'
              else 'Niciun act în spate — pleacă de tot'
         end

  -- ── RĂMÂNE ───────────────────────────────────────────────────────────────
  union all
  select 'Facturi emise', 'invoices',
         (select count(*)::int from public.invoices f where f.customer_id = p_customer_id and f.deleted_at is null),
         'rămâne', 'Act contabil — L. 82/1991 art. 25: 5 ani de la 1 iulie a anului următor'
  union all
  select 'Facturi primite', 'received_invoices',
         (select count(*)::int from public.received_invoices f where f.customer_id = p_customer_id),
         'rămâne', 'Pe ea stă deducerea TVA'
  union all
  select 'Contracte', 'contracts',
         (select count(*)::int from public.contracts k where k.customer_id = p_customer_id),
         'rămâne', 'Obligaţie legală şi apărare în justiţie — art. 17 alin. (3) lit. b) şi e)'
  union all
  select 'Identitatea îngheţată pe contract', 'contract_party_snapshots',
         (select count(*)::int from public.contract_party_snapshots s where s.customer_id = p_customer_id),
         'rămâne', 'Un contract fără numele părţii nu mai e contract'
  union all
  select 'Vânzări', 'sales',
         (select count(*)::int from public.sales s where s.customer_id = p_customer_id),
         'rămâne', 'Faptul vânzării e act contabil'

  -- ── DE CITIT CU OCHII ────────────────────────────────────────────────────
  union all
  select 'Acte încărcate pe client', 'customer_documents',
         (select count(*)::int from public.customer_documents d where d.customer_id = p_customer_id),
         'de citit cu ochii',
         'Unele sunt acte de cunoaştere a clientelei (L. 129/2019 art. 21, 5 ani), altele nu. Felul actului nu e completat în bază, deci nu se poate deosebi automat';
end;
$$;

comment on function public.cererea_gdpr_ce_ar_pleca(uuid) is
  'CITEŞTE, nu şterge. Ce ar pleca, ce s-ar anonimiza şi ce rămâne la o cerere GDPR de ştergere pentru un client, cu temeiul scris. Feliile din specul 2026-08-17, clasa C.';
