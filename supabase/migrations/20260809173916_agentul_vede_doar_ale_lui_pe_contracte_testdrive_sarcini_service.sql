-- Aceeaşi regulă ca la facturi, pe restul modulelor.
--
-- Decizie owner, 9 aug 2026. Ce rămâne COMUN, tot decizia lui:
--   · maşinile  — stocul e al curţii, nu al agentului; altfel n-ar putea vinde
--                 ce a adăugat colegul (bugul din 7 aug, reparat ca defect)
--   · clienţii  — ca să nu apară acelaşi om de două ori, introdus de doi agenţi
--                 care nu se văd
--
-- „Al meu" înseamnă: mi-a fost ATRIBUIT (coloana pusă de patron) sau l-am
-- făcut eu. Patronul şi administratorul văd tot, prin `can_manage_users`.
--
-- 🟥 Rândurile vechi fără agent trecut rămân vizibile tuturor. Owner-ul:
-- „nu contează că n-au agent, erau nişte date introduse haotic; important e în
-- viitor să se facă cum trebuie." Deci regula se impune intrărilor NOI, iar
-- nimeni nu pierde azi accesul la ce vedea ieri. Fără migrări care ghicesc
-- cui aparţin cele 353 de contracte.
--
-- ## Probat (rulat şi anulat, 9 aug 2026), dealership cu 1 patron + 1 agent
--
--   modul            agent   patron
--   contracte           47       86     (47 = 4 ale lui + 43 rânduri vechi)
--   test drive           6       32
--   sarcini             10       84
--   service              0       17
--   maşini              52       52     ← comune, cum s-a decis
--   clienţi             85       85     ← comune, cum s-a decis
--
-- Maşinile şi clienţii ies egali: dovada că filtrarea loveşte exact unde
-- trebuie şi nu „strânge" tot ce prinde.

-- ── Contracte ────────────────────────────────────────────────────────────
drop policy if exists "Users see own dealership contracts" on public.contracts;

create policy "Users see own dealership contracts" on public.contracts
for select
using (
  (
    (
      dealership_id in (select p.dealership_id from public.profiles p where p.id = (select auth.uid()))
      and (select d.is_active from public.dealerships d where d.id = contracts.dealership_id)
      and (
        contracts.assigned_agent_id = (select auth.uid())
        or contracts.created_by = (select auth.uid())
        or contracts.assigned_agent_id is null   -- rând vechi, rămâne vizibil
        or public.can_manage_users((select auth.uid()))
      )
    )
    or public.is_saas_admin((select auth.uid()))
  )
  and (select public.dealership_has_feature(contracts.dealership_id, 'module.documents'))
);

-- ── Test drive ───────────────────────────────────────────────────────────
drop policy if exists test_drives_select on public.test_drives;

create policy test_drives_select on public.test_drives
for select
using (
  (
    (
      dealership_id = (select p.dealership_id from public.profiles p where p.id = (select auth.uid()))
      and (select d.is_active from public.dealerships d where d.id = test_drives.dealership_id)
      and (
        test_drives.assigned_agent_id = (select auth.uid())
        or test_drives.created_by = (select auth.uid())
        or test_drives.assigned_agent_id is null
        or public.can_manage_users((select auth.uid()))
      )
    )
    or public.is_saas_admin((select auth.uid()))
  )
  and (select public.dealership_has_feature(test_drives.dealership_id, 'module.test_drive'))
);

-- ── Sarcini ──────────────────────────────────────────────────────────────
-- Aici „atribuit" e chiar sensul coloanei: o sarcină se dă cuiva.
drop policy if exists "Users see own dealership tasks" on public.tasks;

create policy "Users see own dealership tasks" on public.tasks
for select
using (
  (
    (
      dealership_id in (select p.dealership_id from public.profiles p where p.id = (select auth.uid()))
      and (select d.is_active from public.dealerships d where d.id = tasks.dealership_id)
      and (
        tasks.assigned_to = (select auth.uid())
        or tasks.created_by = (select auth.uid())
        or tasks.assigned_to is null
        or public.can_manage_users((select auth.uid()))
      )
    )
    or public.is_saas_admin((select auth.uid()))
  )
  and (select public.dealership_has_feature(tasks.dealership_id, 'module.tasks'))
);

-- ── Service ──────────────────────────────────────────────────────────────
-- Singurul indiciu de apartenenţă e cine a deschis comanda.
drop policy if exists service_orders_select on public.service_orders;

create policy service_orders_select on public.service_orders
for select
using (
  (
    (
      dealership_id in (select p.dealership_id from public.profiles p where p.id = (select auth.uid()))
      and (select d.is_active from public.dealerships d where d.id = service_orders.dealership_id)
      and (
        service_orders.created_by = (select auth.uid())
        or service_orders.created_by is null
        or public.can_manage_users((select auth.uid()))
      )
    )
    or public.is_saas_admin((select auth.uid()))
  )
  and (select public.dealership_has_feature(service_orders.dealership_id, 'module.service'))
);
