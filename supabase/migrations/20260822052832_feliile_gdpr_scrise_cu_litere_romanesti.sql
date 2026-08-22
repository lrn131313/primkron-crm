-- Aceleași felii, dar scrise cu literele românești.
--
-- ## Ce se vedea
--
-- Fereastra „Cerere ștergere date (GDPR)" de pe fișa clientului Andrei
-- Munteanu, măsurată în browser pe 22 aug 2026. Pe același ecran, unul sub
-- altul:
--
--     „Cerere de ștergere a datelor"      ← scris în interfață
--     „Istoricul discuţiilor"             ← venit din bază
--
-- Primul „ș" are VIRGULĂ dedesubt (U+0219, româna corectă). Al doilea „ş" are
-- SEDILĂ (U+015F) — literă turcească, moștenită din Windows-urile vechi. Arată
-- aproape la fel, dar sunt două caractere diferite, ca „a" și „b".
--
-- ## De ce contează
--
-- Textul ăsta nu rămâne pe ecran. Dealerul are o lună să-i răspundă ÎN SCRIS
-- omului care a cerut ștergerea (art. 12 alin. 3), iar temeiurile de aici se
-- copiază în răspunsul acela. O scrisoare oficială cu litere turcești
-- amestecate printre cele românești se citește ca neglijență — și e o adresă
-- către o autoritate, nu o notiță internă.
--
-- Mai e ceva: cuvintele astea sunt CHEI. Ecranul grupează rândurile după
-- coloana `hotarare` (ce i se întâmplă feliei), iar cele două scrieri sunt chei
-- DIFERITE pentru calculator, deși ochiul le vede la fel. Cât timp baza și
-- ecranul folosesc aceeași literă merge — dar e o potrivire care ține de noroc,
-- nu de regulă.
--
-- Clasa e măsurată deja aici, pe 8 august: județul „Braşov" (sedilă) venit din
-- registrul comerțului nu se potrivea cu „Brașov" (virgulă) din lista noastră,
-- iar căsuța de județ apărea GOALĂ deși datele fuseseră aduse.
--
-- ## Ce se schimbă
--
-- Doar literele. Numărătorile, feliile și temeiurile sunt neatinse — se poate
-- verifica cu `diff` față de migrarea 20260822050852.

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

  -- Are în spate fapte contabile? De asta atârnă soarta fișei lui.
  select exists (
    select 1 from public.invoices f where f.customer_id = p_customer_id and f.deleted_at is null
    union all
    select 1 from public.contracts k where k.customer_id = p_customer_id
  ) into v_are_acte;

  return query
  -- ── SE ȘTERGE ────────────────────────────────────────────────────────────
  select 'Marketing și consimțământ'::text, 'customers (rubrici)'::text,
         (select count(*)::int from public.customers c
           where c.id = p_customer_id
             and (c.marketing_consent is true or c.marketing_consent_date is not null
                  or c.marketing_consent_channels is not null)),
         'se șterge'::text,
         'Consimțământ retras — art. 17 alin. (1) lit. b)'::text
  union all
  select 'Notițe comerciale', 'customer_notes',
         (select count(*)::int from public.customer_notes n where n.customer_id = p_customer_id),
         'se șterge', 'Nu ține niciun act în spate'
  union all
  select 'Istoricul discuțiilor', 'communication_logs',
         (select count(*)::int from public.communication_logs l where l.customer_id = p_customer_id),
         'se șterge', 'Nu ține niciun act în spate'
  union all
  select 'Rezervări de mașină', 'car_reservations',
         (select count(*)::int from public.car_reservations r where r.customer_id = p_customer_id),
         'se șterge', 'Interes comercial trecut, fără urmare contabilă'
  union all
  -- Test drive-ul pleacă doar dacă n-a ieșit un acord din el. Acordul e
  -- contract semnat; contractul rămâne, iar plimbarea e dovada din spatele lui.
  select 'Test drive fără acord', 'test_drives',
         (select count(*)::int from public.test_drives t
           where t.customer_id = p_customer_id
             and not exists (select 1 from public.contracts k where k.test_drive_id = t.id)),
         'se șterge', 'Nu s-a semnat nicio hârtie pe plimbarea asta'
  union all
  select 'Test drive CU acord semnat', 'test_drives',
         (select count(*)::int from public.test_drives t
           where t.customer_id = p_customer_id
             and exists (select 1 from public.contracts k where k.test_drive_id = t.id)),
         'rămâne', 'E dovada din spatele unui contract — art. 17 alin. (3) lit. b)'
  union all
  -- Un lead din care a ieșit o vânzare e originea unui act. Restul pleacă.
  select 'Lead-uri fără vânzare', 'sales_pipeline',
         (select count(*)::int from public.sales_pipeline sp
           where sp.customer_id = p_customer_id
             and not exists (select 1 from public.sales s where s.pipeline_deal_id = sp.id)),
         'se șterge', 'N-a produs niciun act'
  union all
  select 'Lead-uri din care a ieșit o vânzare', 'sales_pipeline',
         (select count(*)::int from public.sales_pipeline sp
           where sp.customer_id = p_customer_id
             and exists (select 1 from public.sales s where s.pipeline_deal_id = sp.id)),
         'rămâne', 'Spune din ce a ieșit un act contabil'

  -- ── SE ANONIMIZEAZĂ ──────────────────────────────────────────────────────
  union all
  select 'Jurnalul de activitate', 'activity_log',
         (select count(*)::int from public.activity_log a where a.customer_id = p_customer_id),
         'se anonimizează', 'Fapta rămâne (cine, ce, când), numele omului iese'
  union all
  select 'Fișa clientului', 'customers',
         (select count(*)::int from public.customers c where c.id = p_customer_id),
         case when v_are_acte then 'se anonimizează' else 'se șterge' end,
         case when v_are_acte
              then 'Are acte în spate: numele, CNP-ul, actul de identitate, adresa și IBAN-ul ies; rândul rămâne ca să nu rupă facturile'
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
         'rămâne', 'Obligație legală și apărare în justiție — art. 17 alin. (3) lit. b) și e)'
  union all
  select 'Identitatea înghețată pe contract', 'contract_party_snapshots',
         (select count(*)::int from public.contract_party_snapshots s where s.customer_id = p_customer_id),
         'rămâne', 'Un contract fără numele părții nu mai e contract'
  union all
  select 'Vânzări', 'sales',
         (select count(*)::int from public.sales s where s.customer_id = p_customer_id),
         'rămâne', 'Faptul vânzării e act contabil'

  -- ── DE CITIT CU OCHII ────────────────────────────────────────────────────
  union all
  select 'Acte încărcate pe client', 'customer_documents',
         (select count(*)::int from public.customer_documents d where d.customer_id = p_customer_id),
         'de citit cu ochii',
         'Unele sunt acte de cunoaștere a clientelei (L. 129/2019 art. 21, 5 ani), altele nu. Felul actului nu e completat în bază, deci nu se poate deosebi automat';
end;
$$;

comment on function public.cererea_gdpr_ce_ar_pleca(uuid) is
  'CITEȘTE, nu șterge. Ce ar pleca, ce s-ar anonimiza și ce rămâne la o cerere GDPR de ștergere pentru un client, cu temeiul scris. Feliile din specul 2026-08-17, clasa C.';
