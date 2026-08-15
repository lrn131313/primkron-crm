-- Probă: paznicii care verifică „legătura asta e din firma mea?" sunt LEGAŢI.
--
--   Rulează cu `mcp__supabase__execute_sql` (sau prin API-ul de administrare).
--   Nu scrie NIMIC: tot ce încearcă să scrie e într-o tranzacţie dată înapoi.
--
-- ## De ce există proba asta
--
-- O vânzare are pe ea şase legături: clientul, agentul, maşina, maşina luată
-- la schimb, cine a recomandat, şi oportunitatea din care s-a născut. Lacătul
-- de rând (RLS) verifică doar că vânzarea ÎNSĂŞI e a firmei tale — nu şi că
-- maşina de pe ea e tot a ta.
--
-- 🟥 Funcţiile care fac verificarea existau în bază din mai 2026, dar NU erau
-- legate de niciun declanşator. Un paznic angajat care n-a primit tura: e pe
-- statul de plată, poarta e liberă, şi nimic nu dă eroare. Legate pe 15 aug
-- 2026 (migrarea `20260815193734`).
--
-- ⚠️ Un `CREATE OR REPLACE FUNCTION` NU pierde declanşatorii, dar un
-- `DROP FUNCTION ... CASCADE` îi ia cu el, tăcut. De-aia proba asta întreabă
-- întâi dacă sunt legaţi, apoi dacă chiar opresc.
--
-- ## Ce trebuie să vezi
--
--   pasul 1 → paznici_legati = 2
--   pasul 2 → EROARE 23503 „customer_id … nu aparține dealership-ului …"
--   pasul 3 → EROARE 23503 „assigned_to/customer_id … nu aparține …"
--   pasul 4 → rândurile existente: 0 încălcări pe toate cele 9 legături
--
-- 🟥 Dacă paşii 2 şi 3 NU dau eroare, poarta e liberă. `23503` înseamnă că
-- paznicul a oprit; lipsa erorii înseamnă că a lipsit.

-- ── pasul 1: sunt legaţi? ────────────────────────────────────────────────
select count(*) as paznici_legati
from pg_trigger
where tgname in ('_sales_validate_fk_ownership', '_sales_pipeline_validate_fk_ownership');
-- aşteptat: 2

-- ── pasul 2: opresc o vânzare cu clientul altei firme? ───────────────────
-- Pune două firme diferite în locul celor două `:dealership` de mai jos, şi
-- un client care aparţine CELEI DE-A DOUA.
--
-- ⚠️ NU rula un `insert` valid „ca să vezi că merge": inserarea unei vânzări
-- aprinde `auto_generate_deal_drafts`, care CONSUMĂ numere de document reale.
-- Vezi feedback_control_negativ_arde_numere. Controlul pozitiv e la pasul 5,
-- pe o scriere dată înapoi.
/*
insert into public.sales (dealership_id, customer_id, agent_id, sale_price, status)
values ('<firma-A>', '<client-al-firmei-B>', '<agent-al-firmei-A>', 1, 'prospect');
-- aşteptat: ERROR 23503 „customer_id … nu aparține dealership-ului …"
*/

-- ── pasul 3: acelaşi lucru pe oportunităţi ───────────────────────────────
/*
insert into public.sales_pipeline (dealership_id, deal_name, customer_id, assigned_to)
values ('<firma-A>', 'PROBA-PAZNIC', '<client-al-firmei-B>', '<agent-al-firmei-A>');
-- aşteptat: ERROR 23503 „customer_id … nu aparține dealership-ului …"
*/

-- ── pasul 4: rândurile existente respectă regula? ────────────────────────
select 'sales.customer_id' as legatura, count(*) as randuri_gresite
from public.sales s
left join public.customers c on c.id = s.customer_id and c.dealership_id = s.dealership_id
where c.id is null
union all
select 'sales.agent_id', count(*)
from public.sales s
left join public.profiles p on p.id = s.agent_id and p.dealership_id = s.dealership_id
where p.id is null
union all
select 'sales.car_id', count(*)
from public.sales s
left join public.cars ca on ca.id = s.car_id and ca.dealership_id = s.dealership_id
where s.car_id is not null and ca.id is null
union all
select 'sales.trade_in_car_id', count(*)
from public.sales s
left join public.cars ca on ca.id = s.trade_in_car_id and ca.dealership_id = s.dealership_id
where s.trade_in_car_id is not null and ca.id is null
union all
select 'sales.referred_by_customer_id', count(*)
from public.sales s
left join public.customers c on c.id = s.referred_by_customer_id and c.dealership_id = s.dealership_id
where s.referred_by_customer_id is not null and c.id is null
union all
select 'sales.pipeline_deal_id', count(*)
from public.sales s
left join public.sales_pipeline sp on sp.id = s.pipeline_deal_id and sp.dealership_id = s.dealership_id
where s.pipeline_deal_id is not null and sp.id is null
union all
select 'sales_pipeline.customer_id', count(*)
from public.sales_pipeline sp
left join public.customers c on c.id = sp.customer_id and c.dealership_id = sp.dealership_id
where c.id is null
union all
select 'sales_pipeline.car_id', count(*)
from public.sales_pipeline sp
left join public.cars ca on ca.id = sp.car_id and ca.dealership_id = sp.dealership_id
where sp.car_id is not null and ca.id is null
union all
select 'sales_pipeline.assigned_to', count(*)
from public.sales_pipeline sp
left join public.profiles p on p.id = sp.assigned_to and p.dealership_id = sp.dealership_id
where p.id is null;
-- aşteptat: 0 peste tot

-- ── pasul 5: control POZITIV, fără să scrie nimic ────────────────────────
-- Rescrie pe un rând existent exact valorile pe care le are deja. Paznicul se
-- aprinde şi trebuie să LASE. Apoi se dă totul înapoi.
begin;
update public.sales s
   set customer_id = s.customer_id,
       agent_id = s.agent_id,
       car_id = s.car_id
 where s.id = (select id from public.sales where status = 'prospect' limit 1);
select 'paznicul a lăsat scrierea validă să treacă' as rezultat;
rollback;
