# Alerte ITP / RCA — plan de implementare

> ✅ **EXECUTAT ÎN ÎNTREGIME, 16 august 2026.** Toate cele 12 sarcini, 65 de
> pași. Comiteri `bfd02923` → `b213599c`, publicate (Vercel Ready). Probe:
> `npm run typecheck` 0 erori · `npx vitest run` 241 fișiere / 2848 teste verzi
> · `npx biome check src/` 0 erori · ambele registre cod 0 · tabelul de adevăr
> probat pe bază vie într-o tranzacție dată înapoi · browser pe
> `localhost:8080`, zero erori de consolă pe `/alerte` și `/dashboard`.
> Rezumatul a ce a rămas nereparat e în memoria
> `project_alerte_itp_rca_2026_08_16.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Modulul de alerte ITP/RCA arată câte un rând per document care expiră (nu per mașină), pe un singur ceas — cel al bazei, ora României — cu un buton X care închide exact acel fapt și reapare când faptul se schimbă.

**Architecture:** Toată socoteala se mută în bază, într-o vedere `security_invoker` care emite un rând per (mașină, document) și exclude deja închiderile. Frontend-ul doar desenează. Închiderile stau într-o masă nouă, cu cheie pe cele cinci părți ale faptului.

**Tech Stack:** React 18 · Vite · TypeScript · TanStack Query v5 · Supabase (Postgres 17.6) · Vitest · Biome

**Spec:** `docs/superpowers/specs/2026-08-16-alerte-itp-rca-design.md`

## Global Constraints

- **Textul din interfață e în română.** Numele coloanelor noi din bază — în română.
- **Pragul e 30 de zile**, același pentru ITP și RCA. Un singur loc îl definește.
- **Ceasul e `(now() at time zone 'Europe/Bucharest')::date`**, calculat în BAZĂ. Niciun `toISOString()` și niciun `new Date('yyyy-MM-dd')` pentru „ce zi e azi".
- **Regula „la client" se scrie prin negație:** `coalesce(status,'') = 'sold'`. Niciodată listă albă de stări. `cars.status` e nullable.
- **Migrările se aplică prin `mcp__supabase__apply_migration`**, apoi fișierul se REDENUMEȘTE cu versiunea întoarsă de bază, apoi `python3 scripts/verifica-registrul-migrarilor.py` trebuie să dea cod 0.
- **Funcțiile noi din `public` pornesc închise pentru `anon`** — event trigger-ul o face singur. **Migrările NU adaugă niciun `GRANT … TO anon`.**
- **Verificare finală, nenegociabilă:** `npm run typecheck` (0 erori), `npx vitest run` (toate verzi), browser pe `http://localhost:8080` fără erori de consolă.
- **Comitere:** `git -c user.email=stanoiloren20@gmail.com commit`. `mcp__gitnexus__detect_changes` înainte de fiecare comitere.

---

## Structura fișierelor

**Bază de date (migrări noi)**

| fișier | răspunde de |
|---|---|
| `…_masa_inchiderilor_de_alerte.sql` | unique pe `cars(id, dealership_id)`, masa `inchideri_alerte_documente`, RLS, index, linia din registrul păstrării |
| `…_vederea_alertelor_de_documente.sql` | vederea `v_alerte_itp_rca` + rescrierea indecșilor de pe `cars` |

**Cod nou**

| fișier | răspunde de |
|---|---|
| `src/lib/documenteMasinii/expirare.ts` | singurul loc din TS care spune „data asta cum stă" |
| `src/lib/documenteMasinii/__tests__/expirare.test.ts` | probele ajutorului + potrivirea cu regula SQL |
| `src/hooks/useInchideriAlerte.ts` | scrie și șterge o închidere; invalidează cele trei chei |
| `src/hooks/__tests__/useInchideriAlerte.test.tsx` | tabelul de adevăr al X-ului, partea de client |
| `src/test/alerteleAuUnSingurCeas.test.ts` | pază: niciun fișier nu-și mai numără singur zilele |

**Cod modificat**

| fișier | ce se schimbă |
|---|---|
| `src/hooks/useAlertsPaginated.ts` | citește vederea; rând = alertă; pierde `buildDateCutoff` și filtrele scoase |
| `src/components/alerts/AlertsList.tsx` | coloane noi; X cu „Anulează"; click-through; etichetă `sold_pending`; total real |
| `src/components/alerts/AlertsFilters.tsx` | scoate două filtre × două randări + cod mort |
| `src/components/alerts/AlertsKpiCards.tsx` | numără pe vedere; scoate cardul „ITP + RCA" |
| `src/pages/alerts/AlertsIndex.tsx` | transmite `totalCount` |
| `src/components/dashboard/AlertsItpRcaCard.tsx` | citește vederea; fără `.neq('sold')`, fără hotarul de 6 luni |
| `src/components/cars/ItpRcaBadge.tsx` | folosește ajutorul comun; pierde banda de 60 |
| `src/pages/cars/CarsIndex.tsx` | folosește ajutorul comun în loc de `new Date(...) < now` |
| `src/pages/settings/sections/NotificationsSection.tsx` | scoate „ITP expiră" și „RCA expiră" |

---

## Task 1: Masa închiderilor

**Files:**
- Create: `supabase/migrations/20260816120000_masa_inchiderilor_de_alerte.sql`
- Test: se probează prin SQL, în tranzacții date înapoi (vezi pașii)

**Interfaces:**
- Produces: masa `public.inchideri_alerte_documente` cu coloanele
  `id uuid`, `dealership_id uuid`, `car_id uuid`, `tip text`,
  `data_expirare date`, `la_client boolean`, `destinatar_id uuid`,
  `inchis_de uuid`, `inchis_la timestamptz`.
  Cheie unică `nulls not distinct` pe
  `(car_id, tip, data_expirare, la_client, destinatar_id)`.

- [x] **Step 1: Scrie migrarea**

```sql
-- Închiderile de alerte: „am văzut treaba asta".
--
-- X-ul de pe un rând de alertă nu înseamnă „ignoră mașina asta pe veci" — e ca
-- la e-mail, când apeși „citit". Expeditorul nu e blocat; mâine îți scrie din
-- nou și mesajul nou apare.
--
-- „Treaba" e formată din CINCI lucruri. Se schimbă oricare → e altă treabă →
-- alerta reapare singură:
--
--   1. care mașină            (car_id)
--   2. ce document            (tip: itp | rca)
--   3. ce termen              (data_expirare)
--   4. e la mine sau la om    (la_client)
--   5. CARE om                (destinatar_id)
--
-- 🟥 De ce trebuie și al cincilea. Declanșatorul `fn_sync_car_status_on_sale`
-- face literalmente `status='available', sold_to=NULL` la ieșirea din „livrat".
-- Deci vândut → întors → vândut din nou e un drum normal (retur, anulare,
-- schimb de mașină pe aceeași vânzare). Fără `destinatar_id`, al doilea
-- cumpărător ar cădea pe aceeași cheie ca primul și n-ar fi sunat NICIODATĂ.
--
-- 🟥 `unique nulls not distinct` (Postgres 15+; noi suntem pe 17.6). Fără el,
-- Postgres tratează două NULL-uri ca „necunoscute", deci nu se ciocnesc — și
-- cheia n-ar mai fi cheie pentru mașinile din stoc, unde `destinatar_id` e gol.

-- Cheia străină compusă are nevoie de o țintă unică. `cars` are azi doar
-- `cars_pkey` pe `id`. Tiparul există deja pe `sales` (`uq_sales_id_dealership`).
alter table public.cars
  add constraint uq_cars_id_dealership unique (id, dealership_id);

create table public.inchideri_alerte_documente (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null,
  car_id uuid not null,
  tip text not null check (tip in ('itp', 'rca')),
  data_expirare date not null,
  la_client boolean not null,
  destinatar_id uuid references public.customers(id) on delete set null,
  inchis_de uuid references public.profiles(id) on delete set null,
  inchis_la timestamptz not null default now(),

  -- 🟥 Al doilea lacăt împotriva scurgerii între firme: nu poți scrie o
  -- închidere pentru mașina altei firme, oricât ai încerca. Primul lacăt e
  -- RLS-ul de mai jos; al treilea e `security_invoker` pe vedere.
  constraint fk_inchideri_masina_firmei
    foreign key (car_id, dealership_id)
    references public.cars (id, dealership_id) on delete cascade,

  constraint uq_inchidere_pe_fapt
    unique nulls not distinct (car_id, tip, data_expirare, la_client, destinatar_id)
);

-- Vederea întreabă masa asta o dată per alertă, cu `not exists`. Fără index,
-- fiecare întrebare ar citi masa întreagă.
create index idx_inchideri_pe_fapt
  on public.inchideri_alerte_documente (car_id, tip, data_expirare);

alter table public.inchideri_alerte_documente enable row level security;

create policy inchideri_alerte_select on public.inchideri_alerte_documente
  for select using (
    dealership_id in (
      select p.dealership_id from public.profiles p where p.id = (select auth.uid())
    )
  );

create policy inchideri_alerte_insert on public.inchideri_alerte_documente
  for insert with check (
    dealership_id in (
      select p.dealership_id from public.profiles p where p.id = (select auth.uid())
    )
  );

-- „Anulează" e o ștergere, nu o amânare a scrierii: închiderea se scrie
-- imediat, ca s-o vadă și ceilalți agenți, iar Anulează o ia înapoi.
create policy inchideri_alerte_delete on public.inchideri_alerte_documente
  for delete using (
    dealership_id in (
      select p.dealership_id from public.profiles p where p.id = (select auth.uid())
    )
  );

comment on table public.inchideri_alerte_documente is
  'X-urile de pe alertele ITP/RCA. Cheia e FAPTUL (mașină + document + dată + la cine e + CARE om), nu mașina. Vezi specul 2026-08-16-alerte-itp-rca-design.md.';

-- Registrul de păstrare: santinela `registrul_pastrarii_e_complet()` cade dacă
-- o masă n-are linie. Ștergerea la 90 de zile o ia automat, fiindcă
-- `sterge_datele_firmei` enumeră din catalog — masa are `dealership_id`.
insert into public.registrul_pastrarii (masa, regula, clasa, termen_luni, coloana_data, ce_tine, de_ce)
values (
  'inchideri_alerte_documente', 'implicita', 'dealer', null, null,
  'Care alerte de ITP/RCA au fost închise cu X: mașina, documentul, termenul, la cine era mașina și cine a apăsat.',
  'Trăiește și moare cu firma. Nu e document financiar-contabil, deci n-are termen legal de păstrare; e o notiță de lucru care spune „am văzut asta". Fără ea, alertele închise ar reapărea toate la ștergere.'
);
```

- [x] **Step 2: Aplică migrarea**

Rulează `mcp__supabase__apply_migration` cu numele `masa_inchiderilor_de_alerte` și conținutul de mai sus (fără comentariile de tip `--` de la început, dacă unealta se plânge de mărime — dar preferabil cu tot).

Așteptat: `{"success": true}`.

- [x] **Step 3: Redenumește fișierul cu versiunea întoarsă de bază**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
python3 scripts/verifica-registrul-migrarilor.py
```
Așteptat: raportează „există pe disc ca 20260816120000" și numărul real din bază. Redenumește fișierul cu numărul real, apoi rulează din nou.
Așteptat a doua oară: `✅ Se potrivesc. Registrul e curat.` (cod 0)

- [x] **Step 4: Probează cheia unică — control NEGATIV**

Rulează cu `mcp__supabase__execute_sql`:

```sql
begin;
-- două închideri identice, cu destinatar GOL (cazul „în stoc")
insert into public.inchideri_alerte_documente (dealership_id, car_id, tip, data_expirare, la_client)
select c.dealership_id, c.id, 'itp', '2026-09-05'::date, false
from public.cars c where c.deleted_at is null limit 1;

insert into public.inchideri_alerte_documente (dealership_id, car_id, tip, data_expirare, la_client)
select c.dealership_id, c.id, 'itp', '2026-09-05'::date, false
from public.cars c where c.deleted_at is null limit 1;
rollback;
```
Așteptat: **eroare `23505`** la a doua inserare. Dacă trece, `nulls not distinct` lipsește și cheia nu e cheie.

- [x] **Step 5: Probează cheia străină compusă — control NEGATIV**

```sql
begin;
insert into public.inchideri_alerte_documente (dealership_id, car_id, tip, data_expirare, la_client)
select d2.id, c.id, 'itp', '2026-09-05'::date, false
from public.cars c
cross join lateral (
  select id from public.dealerships where id <> c.dealership_id limit 1
) d2
where c.deleted_at is null limit 1;
rollback;
```
Așteptat: **eroare `23503`** — „mașina altei firme". Dacă trece, lacătul lipsește.

- [x] **Step 6: Probează registrul de păstrare**

```bash
python3 scripts/verifica-registrul-pastrarii.py
```
Așteptat: cod 0. Dacă dă 1, linia din registru lipsește sau e incompletă.

- [x] **Step 7: Comite**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
git add supabase/migrations/
git -c user.email=stanoiloren20@gmail.com commit -m "feat(alerte): masa închiderilor — cheia e FAPTUL, nu mașina

Cinci părți: mașina, documentul, termenul, la cine e, și CARE om.
Al cincilea nu e lux: declanșatorul face sold → available (sold_to=NULL),
deci vândut-întors-vândut e un drum normal, iar fără destinatar al doilea
cumpărător n-ar fi sunat niciodată.

unique NULLS NOT DISTINCT — altfel două NULL-uri nu se ciocnesc și cheia nu
mai e cheie pentru mașinile din stoc. Postgres 17.6, deci e disponibil.

Cheie străină compusă (car_id, dealership_id) — al doilea lacăt contra
scurgerii între firme. A cerut un unique nou pe cars(id, dealership_id);
tiparul exista deja pe sales.

Probat: două închideri identice → 23505; închidere pe mașina altei firme →
23503; registrul de păstrare → cod 0."
```

---

## Task 2: Vederea alertelor

**Files:**
- Create: `supabase/migrations/20260816130000_vederea_alertelor_de_documente.sql`

**Interfaces:**
- Consumes: `public.inchideri_alerte_documente` (Task 1)
- Produces: vederea `public.v_alerte_itp_rca` cu coloanele
  `id text` (`car_id:tip`), `car_id uuid`, `dealership_id uuid`, `tip text`,
  `data_expirare date`, `zile_ramase int`, `stare text` (`expirat` |
  `expira_curand`), `la_client boolean`, `destinatar_id uuid`,
  `client_nume text`, `vanzare_id uuid`, `data_vanzare date`,
  `make text`, `model text`, `year int`, `stock_number text`, `vin text`,
  `status text`.

- [x] **Step 1: Scrie migrarea**

```sql
-- Vederea alertelor de documente: un rând = o treabă de făcut.
--
-- ## De ce nu un rând per mașină
--
-- Azi lista arată *mașini care au o problemă*. Corect e o listă de *probleme*.
-- Ca la lista de cumpărături: scrii „pâine" și „lapte" pe două rânduri, nu
-- „Profi" pe un rând și bifezi jumătate din el.
--
-- 🟥 Cazul care obligă. Mercedes Clasa C e în listă DOAR din cauza RCA-ului
-- expirat în feb 2026; ITP-ul lui e feb 2027, perfect valabil. Cu un X pe rând,
-- ori închizi și ITP-ul din 2027 — o alertă stinsă înainte să se aprindă, fără
-- nicio urmă în interfață — ori ascunzi jumătatea pe care n-a văzut-o nimeni.
-- Ambele pierd informație. Nu există a treia variantă cât timp rândul e mașina.
--
-- ## De ce socoteala se face AICI, nu în browser
--
-- Erau patru ceasuri: două pe ora Greenwich (`toISOString()`), două pe fusul
-- browserului. O zi de expirare e o zi din calendarul ROMÂNESC — nu depinde de
-- unde stă laptopul patronului. Iar hotarul de 30 de zile era memoizat la
-- deschiderea paginii: o filă lăsată trei zile întreba baza cu hotarul de acum
-- trei zile.
--
-- ⚠️ Nu se poate `ALTER VIEW … SET timezone` (merge doar pe funcții), deci fusul
-- se scrie explicit în corp, ca în `generate_contract_number`.
--
-- ## De ce `security_invoker`
--
-- Fără el, vederea ar citi cu drepturile celui care a creat-o și ar sări peste
-- lacătele de rând — inclusiv peste închiderile altei firme, care i-ar stinge
-- alertele. 4 din cele 5 vederi ale proiectului îl au; a cincea e chiar lecția.
--
-- ## De ce `lateral (values …)` și nu `union all`
--
-- Cu `union all` ar trebui scris de două ori același bloc de 25 de linii, unul
-- pentru ITP și unul pentru RCA — două copii care trebuie ținute în pas. Exact
-- clasa de defect care ne-a mușcat de fiecare dată (liste scrise de mână care
-- derivează). Cu `lateral (values …)` regula e scrisă O SINGURĂ DATĂ.
--
-- ⚠️ Prețul: planificatorul nu mai poate folosi indecșii parțiali per coloană,
-- deci citește masa `cars` întreagă. La 101 de mașini e nimic. Dacă vreodată
-- devine lent, transformarea în `union all` e mecanică — dar atunci se scrie un
-- test care ține cele două ramuri identice.

-- Indecșii sar azi peste mașinile vândute — adică peste exact rândurile care
-- contează pentru motivul #2 al ownerului (mașina la client).
drop index if exists public.idx_cars_itp_expiry;
drop index if exists public.idx_cars_rca_expiry;
create index idx_cars_itp_expiry on public.cars (dealership_id, itp_expiry_date)
  where deleted_at is null and itp_expiry_date is not null;
create index idx_cars_rca_expiry on public.cars (dealership_id, rca_expiry_date)
  where deleted_at is null and rca_expiry_date is not null;

create or replace view public.v_alerte_itp_rca
with (security_invoker = true) as
with azi as (
  select (now() at time zone 'Europe/Bucharest')::date as d
)
select
  -- 🟥 Cheia de rând NU poate fi `car_id`. Cursorul de paginare e
  -- (data_expirare, id), iar o mașină din bază are ITP și RCA pe ACEEAȘI dată
  -- (Audi A4, 2026-03-15). Două rânduri cu aceeași pereche → unul dispare
  -- definitiv la marginea de pagină.
  c.id::text || ':' || doc.tip                              as id,
  c.id                                                      as car_id,
  c.dealership_id                                           as dealership_id,
  doc.tip                                                   as tip,
  doc.data_expirare                                         as data_expirare,
  (doc.data_expirare - azi.d)::int                          as zile_ramase,
  case when doc.data_expirare < azi.d then 'expirat' else 'expira_curand' end as stare,

  -- „La client" se decide după STAREA mașinii, nu după prezența unui nume:
  -- `sold_to` e folosit și pentru rezervări. Și se scrie prin negație, cu
  -- `coalesce`, fiindcă `cars.status` poate fi NULL (iar NULL <> 'sold' dă NULL).
  (coalesce(c.status, '') = 'sold')                         as la_client,
  case when coalesce(c.status, '') = 'sold' then c.sold_to end as destinatar_id,

  coalesce(
    nullif(trim(cl.company_name), ''),
    nullif(trim(concat_ws(' ', cl.first_name, cl.last_name)), '')
  )                                                         as client_nume,

  v.id                                                      as vanzare_id,
  coalesce(v.actual_delivery_date, (c.sold_at at time zone 'Europe/Bucharest')::date) as data_vanzare,

  c.make, c.model, c.year, c.stock_number, c.vin, c.status
from public.cars c
cross join azi
-- Regula scrisă O SINGURĂ DATĂ, pentru amândouă documentele.
cross join lateral (values
  ('itp'::text, c.itp_expiry_date),
  ('rca'::text, c.rca_expiry_date)
) as doc(tip, data_expirare)
left join public.customers cl
  on cl.id = case when coalesce(c.status, '') = 'sold' then c.sold_to end
-- Vânzarea LIVRATĂ, nu prima găsită: o mașină poate avea și o vânzare pierdută.
-- `sales` n-are unique pe `car_id`, deci fără `order by` s-ar alege la întâmplare.
left join lateral (
  select s.id, s.actual_delivery_date
  from public.sales s
  where s.car_id = c.id and s.status = 'livrat' and s.deleted_at is null
  order by s.actual_delivery_date desc nulls last, s.created_at desc
  limit 1
) v on true
where c.deleted_at is null
  and doc.data_expirare is not null
  and doc.data_expirare <= azi.d + 30
  and not exists (
    select 1
    from public.inchideri_alerte_documente i
    where i.car_id = c.id
      and i.tip = doc.tip
      and i.data_expirare = doc.data_expirare
      and i.la_client = (coalesce(c.status, '') = 'sold')
      -- `is not distinct from` tratează NULL = NULL, spre deosebire de `=`.
      and i.destinatar_id is not distinct from
          (case when coalesce(c.status, '') = 'sold' then c.sold_to end)
  );

comment on view public.v_alerte_itp_rca is
  'Un rând = o alertă (mașină + document). Ceasul e ora României, calculat aici. Închiderile sunt deja excluse. `id` e sintetic (car_id:tip) fiindcă o mașină poate avea ITP și RCA pe aceeași dată. Vezi migrarea 20260816130000.';
```

- [x] **Step 2: Aplică migrarea și redenumește fișierul**

Ca la Task 1, pașii 2-3. `python3 scripts/verifica-registrul-migrarilor.py` → cod 0.

- [x] **Step 3: Probează că vederea dă un rând per DOCUMENT, nu per mașină**

```sql
select
  (select count(*) from public.v_alerte_itp_rca) as randuri_alerte,
  (select count(distinct car_id) from public.v_alerte_itp_rca) as masini_distincte,
  (select count(*) from public.v_alerte_itp_rca where la_client) as la_client,
  (select count(*) from public.v_alerte_itp_rca where stare = 'expirat') as expirate;
```
Așteptat: `randuri_alerte` **strict mai mare** decât `masini_distincte` (măsurat pe 16 aug 2026: 18 vs 17). `la_client` ≥ 2.

- [x] **Step 4: Probează că `id` e unic — controlul care apără paginarea**

```sql
select count(*) as id_uri_duplicate from (
  select id from public.v_alerte_itp_rca group by id having count(*) > 1
) x;
```
Așteptat: **0**.

Și controlul care arată de ce a fost nevoie:
```sql
select car_id, data_expirare, count(*) as randuri
from public.v_alerte_itp_rca
group by car_id, data_expirare having count(*) > 1;
```
Așteptat: **cel puțin un rând** (Audi A4 cu ITP și RCA pe aceeași dată). Dacă `id` ar fi fost `car_id`, aceste rânduri s-ar fi călcat.

- [x] **Step 5: Probează ceasul — mașina care expiră AZI nu e „expirat"**

```sql
select stare, zile_ramase
from public.v_alerte_itp_rca
where data_expirare = (now() at time zone 'Europe/Bucharest')::date;
```
Așteptat: `stare = 'expira_curand'`, `zile_ramase = 0`. **Nu** `expirat`.

- [x] **Step 6: Probează că închiderea chiar ascunde rândul**

```sql
begin;
insert into public.inchideri_alerte_documente (dealership_id, car_id, tip, data_expirare, la_client, destinatar_id)
select a.dealership_id, a.car_id, a.tip, a.data_expirare, a.la_client, a.destinatar_id
from public.v_alerte_itp_rca a limit 1;

select count(*) as randuri_dupa_inchidere from public.v_alerte_itp_rca;
rollback;
```
Așteptat: cu unul mai puțin decât la pasul 3.

- [x] **Step 7: Comite**

```bash
git add supabase/migrations/
git -c user.email=stanoiloren20@gmail.com commit -m "feat(alerte): vederea — un rând = o alertă, pe ceasul României

Un rând per (mașină, document), nu per mașină. Obligatoriu, nu cosmetic:
Mercedes Clasa C e în listă doar pentru RCA; ITP-ul lui e peste un an. Cu X
pe rând ori stingeai alerta de peste un an înainte să se aprindă, ori
ascundeai jumătatea nevăzută.

Ceasul e în bază, ora României. Erau patru ceasuri, dintre care două pe ora
Greenwich; iar hotarul de 30 de zile era memoizat la deschiderea paginii.

id e sintetic (car_id:tip): o mașină din bază ARE ITP și RCA pe aceeași dată,
iar cursorul de paginare e (data_expirare, id) — s-ar fi pierdut un rând la
marginea de pagină.

Regula documentelor e scrisă o SINGURĂ dată, cu lateral (values …), nu
copiată în două ramuri de union all.

Indecșii de pe cars nu mai sar peste vândute — adică peste exact rândurile
motivului #2.

Probat: 18 alerte pe 17 mașini; 0 id-uri duplicate; mașina care expiră azi e
'expira_curand', nu 'expirat'; o închidere scade lista cu un rând."
```

---

## Task 3: Ajutorul TS și potrivirea lui cu regula SQL

**Files:**
- Create: `src/lib/documenteMasinii/expirare.ts`
- Create: `src/lib/documenteMasinii/__tests__/expirare.test.ts`

**Interfaces:**
- Produces:
  - `export const ZILE_PRAG_ALERTA = 30`
  - `export type StareDocument = 'expirat' | 'expira_curand' | 'in_regula'`
  - `export function ziuaDeAzi(): string` — data de azi în ora României, `yyyy-MM-dd`
  - `export function stareaDocumentului(dataExpirare: string | null): { stare: StareDocument; zileRamase: number } | null`

- [x] **Step 1: Scrie testul care pică**

```ts
// src/lib/documenteMasinii/__tests__/expirare.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  stareaDocumentului,
  ziuaDeAzi,
  ZILE_PRAG_ALERTA,
} from '@/lib/documenteMasinii/expirare';

/**
 * Un singur ceas pentru toate ecranele.
 *
 * Înainte erau patru: două pe ora Greenwich (`toISOString()`), două pe fusul
 * browserului. Aceeași mașină, aceeași zi, trei culori diferite pe trei ecrane.
 *
 * Ceasul adevărat e în bază (vederea `v_alerte_itp_rca`). Ajutorul ăsta există
 * doar pentru locurile care NU citesc vederea — eticheta de pe fișa mașinii și
 * filtrele din Stoc. De aceea trebuie să dea exact același răspuns ca SQL-ul.
 */
afterEach(() => {
  vi.useRealTimers();
});

/** Pune ceasul calculatorului la un moment anume, în UTC. */
function ceasulLa(momentUtc: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(momentUtc));
}

describe('ziua de azi e ziua din România, nu a laptopului', () => {
  it('la 22:30 UTC vara, în România e deja mâine', () => {
    // 15 aug 22:30 UTC = 16 aug 01:30 la București (UTC+3)
    ceasulLa('2026-08-15T22:30:00Z');
    expect(ziuaDeAzi()).toBe('2026-08-16');
  });

  it('la 10:00 UTC e aceeași zi', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(ziuaDeAzi()).toBe('2026-08-16');
  });

  it('iarna diferența e de două ore, nu de trei', () => {
    // 15 ian 22:30 UTC = 16 ian 00:30 la București (UTC+2)
    ceasulLa('2026-01-15T22:30:00Z');
    expect(ziuaDeAzi()).toBe('2026-01-16');
  });
});

describe('starea unui document', () => {
  it('fără dată nu există alertă', () => {
    expect(stareaDocumentului(null)).toBeNull();
    expect(stareaDocumentului('')).toBeNull();
    expect(stareaDocumentului('   ')).toBeNull();
  });

  it('o dată stricată nu inventează o stare', () => {
    expect(stareaDocumentului('nu-e-o-data')).toBeNull();
  });

  it('documentul care expiră AZI e încă bun azi', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-08-16')).toEqual({
      stare: 'expira_curand',
      zileRamase: 0,
    });
  });

  it('ieri înseamnă expirat', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-08-15')).toEqual({
      stare: 'expirat',
      zileRamase: -1,
    });
  });

  it('exact la prag încă alertează', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-09-15')).toEqual({
      stare: 'expira_curand',
      zileRamase: 30,
    });
  });

  it('cu o zi peste prag tace', () => {
    ceasulLa('2026-08-16T10:00:00Z');
    expect(stareaDocumentului('2026-09-16')).toEqual({
      stare: 'in_regula',
      zileRamase: 31,
    });
  });

  /* 🟥 Controlul care prinde bugul de dinainte: la 01:30 ora României,
     `toISOString()` dă ziua de IERI, deci hotarul se mută cu o zi înapoi și
     mașina care intră azi în fereastră nu apare. */
  it('răspunsul e același la 01:30 ca la 13:00, în aceeași zi românească', () => {
    ceasulLa('2026-08-15T22:30:00Z'); // 16 aug, 01:30 la București
    const noaptea = stareaDocumentului('2026-09-15');
    ceasulLa('2026-08-16T10:00:00Z'); // 16 aug, 13:00 la București
    const ziua = stareaDocumentului('2026-09-15');
    expect(noaptea).toEqual(ziua);
  });

  it('pragul e 30, o singură dată', () => {
    expect(ZILE_PRAG_ALERTA).toBe(30);
  });
});
```

- [x] **Step 2: Rulează testul, verifică falimentul**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
npx vitest run src/lib/documenteMasinii/__tests__/expirare.test.ts
```
Așteptat: FAIL — `Failed to resolve import "@/lib/documenteMasinii/expirare"`.

- [x] **Step 3: Scrie ajutorul**

```ts
// src/lib/documenteMasinii/expirare.ts

/**
 * Singurul loc din TypeScript care răspunde la „data asta cum stă".
 *
 * ## De ce există
 *
 * Erau patru ceasuri în aplicație. Aceeași mașină — VW Tiguan, ITP pe 16 aug —
 * apărea roșie pe etichetă, portocalie pe tabloul de bord și numărată ca
 * expirată în cardurile de sus. Trei ecrane, trei verdicte, aceeași zi.
 *
 * ## Care e ceasul adevărat
 *
 * Ceasul adevărat e în BAZĂ: vederea `v_alerte_itp_rca` calculează `stare` și
 * `zile_ramase` cu `(now() at time zone 'Europe/Bucharest')::date`. Ecranul de
 * alerte le primește gata făcute și nu socotește nimic.
 *
 * Ajutorul ăsta e pentru locurile care NU citesc vederea: eticheta de pe fișa
 * mașinii și filtrele din Stoc, care au doar data brută. De aceea trebuie să
 * dea EXACT același răspuns ca regula SQL — există un test care le pune față
 * în față.
 *
 * ## De ce nu `new Date()` și nu `toISOString()`
 *
 * `toISOString()` dă ziua de la Greenwich. `new Date()` dă fusul laptopului —
 * al unui patron plecat în Spania, al unui calculator pus pe UTC, al unui VPN.
 * O zi de expirare ITP e o zi din calendarul ROMÂNESC, oriunde ar sta omul.
 */

/** De la câte zile înainte de expirare se face gălăgie. Un singur număr. */
export const ZILE_PRAG_ALERTA = 30;

export type StareDocument = 'expirat' | 'expira_curand' | 'in_regula';

export interface StareaUneiDate {
  stare: StareDocument;
  zileRamase: number;
}

/**
 * Ce zi e azi, în România, ca `yyyy-MM-dd`.
 *
 * `en-CA` fiindcă e singura limbă care scrie datele exact în forma asta —
 * un truc, dar unul stabil și fără bibliotecă.
 */
export function ziuaDeAzi(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Bucharest',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Câte zile de calendar sunt între două zile scrise `yyyy-MM-dd`. */
function zileIntre(de_la: string, pana_la: string): number {
  const a = Date.UTC(
    Number(de_la.slice(0, 4)),
    Number(de_la.slice(5, 7)) - 1,
    Number(de_la.slice(8, 10))
  );
  const b = Date.UTC(
    Number(pana_la.slice(0, 4)),
    Number(pana_la.slice(5, 7)) - 1,
    Number(pana_la.slice(8, 10))
  );
  return Math.round((b - a) / 86_400_000);
}

const FORMA_UNEI_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Starea unui document, după data lui de expirare.
 *
 * Întoarce `null` când nu există dată — fără dată nu există alertă, și nu
 * inventăm una.
 */
export function stareaDocumentului(dataExpirare: string | null): StareaUneiDate | null {
  const data = dataExpirare?.trim();
  if (!data) return null;

  const doarZiua = data.slice(0, 10);
  if (!FORMA_UNEI_DATE.test(doarZiua)) return null;
  if (Number.isNaN(Date.parse(doarZiua))) return null;

  const zileRamase = zileIntre(ziuaDeAzi(), doarZiua);

  if (zileRamase < 0) return { stare: 'expirat', zileRamase };
  if (zileRamase <= ZILE_PRAG_ALERTA) return { stare: 'expira_curand', zileRamase };
  return { stare: 'in_regula', zileRamase };
}
```

- [x] **Step 4: Rulează testul, verifică reușita**

```bash
npx vitest run src/lib/documenteMasinii/__tests__/expirare.test.ts
```
Așteptat: PASS, 11 teste.

- [x] **Step 5: Probează că TS-ul și SQL-ul dau același răspuns**

Rulează cu `mcp__supabase__execute_sql`:

```sql
with azi as (select (now() at time zone 'Europe/Bucharest')::date as d)
select
  (select d from azi)                                as ziua_bazei,
  ((select d from azi) - (select d from azi))::int   as azi_zile_ramase,
  case when (select d from azi) < (select d from azi) then 'expirat' else 'expira_curand' end as azi_stare;
```
Compară `ziua_bazei` cu ce întoarce `ziuaDeAzi()` rulat în Node:
```bash
node -e "console.log(new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Bucharest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))"
```
Așteptat: **aceeași zi**. Dacă diferă, unul din cele două ceasuri e greșit.

- [x] **Step 6: Comite**

```bash
git add src/lib/documenteMasinii/
git -c user.email=stanoiloren20@gmail.com commit -m "feat(alerte): un singur ceas în TS — ora României, nu a laptopului

Erau patru ceasuri. VW Tiguan cu ITP pe 16 aug apărea roșu pe etichetă,
portocaliu pe tabloul de bord și numărat ca expirat în cardurile de sus.

Ceasul adevărat e în bază; ajutorul ăsta e pentru locurile care nu citesc
vederea (eticheta de pe mașină, filtrele din Stoc) și trebuie să dea exact
același răspuns.

Nu toISOString() (ora Greenwich) și nu new Date() (fusul laptopului) — o zi
de expirare ITP e o zi din calendarul românesc, oriunde ar sta omul.

11 teste, inclusiv controlul care prinde bugul vechi: același răspuns la
01:30 ca la 13:00, în aceeași zi românească."
```

---

## Task 4: Lista citește vederea

**Files:**
- Modify: `src/hooks/useAlertsPaginated.ts` (rescriere)

**Interfaces:**
- Consumes: vederea `public.v_alerte_itp_rca` (Task 2)
- Produces:
  - `export interface AlertaDocument` cu câmpurile:
    `id: string`, `car_id: string`, `tip: 'itp' | 'rca'`,
    `data_expirare: string`, `zile_ramase: number`,
    `stare: 'expirat' | 'expira_curand'`, `la_client: boolean`,
    `destinatar_id: string | null`, `client_nume: string | null`,
    `vanzare_id: string | null`, `data_vanzare: string | null`,
    `make: string`, `model: string`, `year: number | null`,
    `stock_number: string | null`, `vin: string | null`, `status: string`
  - `export interface AlertsFiltersType { search?: string; documentType?: 'itp' | 'rca' }`
  - `export const areFiltreAlerteActive: (f: AlertsFiltersType) => boolean` (neschimbat)
  - `export function useAlertsPaginated(filters): ServerPaginatedResult<AlertaDocument>`

- [x] **Step 1: Rescrie hook-ul**

```ts
import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import {
  type ServerFilter,
  type ServerPaginatedResult,
  useServerPaginatedQuery,
} from '@/hooks/useServerPaginatedQuery';
import { queryKeys } from '@/lib/queryKeys';

/* ── Types ── */

export interface AlertsFiltersType {
  search?: string;
  /** Ce document — coloana `tip` din vedere. */
  documentType?: 'itp' | 'rca';
}

/**
 * „E vreun filtru pus?" — citit din OBIECT, nu dintr-o listă ţinută minte.
 *
 * Perechile: `areFiltreActive` (facturi), `areFiltreServiceActive`,
 * `areFiltreMasiniActive`, `areFiltreClientiActive`.
 */
export const areFiltreAlerteActive = (filters: AlertsFiltersType): boolean =>
  Object.values(filters).some((valoare) =>
    Array.isArray(valoare) ? valoare.length > 0 : valoare !== undefined && valoare !== ''
  );

/** Un rând din listă = o alertă, adică o pereche (mașină, document). */
export interface AlertaDocument {
  /** Sintetic: `car_id:tip`. NU e id de mașină — vezi `car_id`. */
  id: string;
  car_id: string;
  tip: 'itp' | 'rca';
  data_expirare: string;
  zile_ramase: number;
  stare: 'expirat' | 'expira_curand';
  la_client: boolean;
  destinatar_id: string | null;
  client_nume: string | null;
  vanzare_id: string | null;
  data_vanzare: string | null;
  make: string;
  model: string;
  year: number | null;
  stock_number: string | null;
  vin: string | null;
  status: string;
}

/* ── Hook ── */

/**
 * Alertele de documente, o pagină odată.
 *
 * 🟥 Nu se socotește NIMIC aici. Vederea din bază (`v_alerte_itp_rca`) dă gata
 * făcute `stare` și `zile_ramase`, pe ora României, și a scos deja rândurile
 * închise cu X.
 *
 * Înainte, hotarul de 30 de zile se socotea în browser ȘI era memoizat la
 * deschiderea paginii — o filă lăsată trei zile continua să întrebe baza cu
 * hotarul de acum trei zile, iar cheia de cache nici nu se schimba.
 */
export function useAlertsPaginated(
  filters: AlertsFiltersType
): ServerPaginatedResult<AlertaDocument> {
  const { dealershipId } = useAuth();

  const serverFilters = useMemo(() => {
    const f: ServerFilter[] = [];
    if (filters.documentType) {
      f.push({ column: 'tip', op: 'eq', value: filters.documentType });
    }
    return f;
  }, [filters.documentType]);

  return useServerPaginatedQuery<AlertaDocument>({
    table: 'v_alerte_itp_rca',
    select: `
      id, car_id, tip, data_expirare, zile_ramase, stare,
      la_client, destinatar_id, client_nume, vanzare_id, data_vanzare,
      make, model, year, stock_number, vin, status
    `,
    dealershipId,
    filters: serverFilters,
    search: filters.search,
    // Caseta promitea „…, client" de mult; abia acum îl și caută.
    searchColumns: ['make', 'model', 'stock_number', 'vin', 'client_nume'],
    sortColumn: 'data_expirare',
    sortDirection: 'asc',
    // Vederea scoate deja mașinile șterse; n-are coloana `deleted_at`.
    softDelete: false,
    queryKeyPrefix: queryKeys.alerts,
    queryKeyExtra: [filters],
  });
}
```

- [x] **Step 2: Verifică tipurile**

```bash
npm run typecheck
```
Așteptat: erori **doar** în consumatorii care încă folosesc forma veche
(`AlertsList.tsx`, `AlertsFilters.tsx`, `AlertsIndex.tsx`). Se repară în Task
6 și 9. Notează-le, nu le repara acum.

- [x] **Step 3: Probează pe date reale că vederea răspunde prin PostgREST**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
set -a && source .env.local && set +a
curl -s "$VITE_SUPABASE_URL/rest/v1/v_alerte_itp_rca?select=id,tip,stare,zile_ramase,client_nume&limit=3" \
  -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" | head -c 600
```
Așteptat: JSON cu `id` de forma `<uuid>:itp`, `stare` din cele două valori.

- [x] **Step 4: Control NEGATIV — vederea respectă lacătele de rând**

```bash
curl -s -o /dev/null -w "cu cheia publică: %{http_code}\n" \
  "$VITE_SUPABASE_URL/rest/v1/v_alerte_itp_rca?select=id&limit=1" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Authorization: Bearer $VITE_SUPABASE_PUBLISHABLE_KEY"
```
Așteptat: **401** sau **200 cu listă goală** — niciodată rânduri. Un `401 "No API key found"` înseamnă variabilă goală, adică probă falsă: verifică `.env.local`.

- [x] **Step 5: Comite**

```bash
git add src/hooks/useAlertsPaginated.ts
git -c user.email=stanoiloren20@gmail.com commit -m "refactor(alerte): lista citește vederea, un rând = o alertă

Nu se mai socotește nimic în browser: starea și zilele vin gata făcute din
bază, pe ora României, cu închiderile deja scoase.

Pleacă buildDateCutoff (ora Greenwich) și hotarul memoizat la montare — o
filă lăsată trei zile întreba baza cu hotarul de acum trei zile, iar cheia de
cache nici nu se schimba.

Sortarea e pe data_expirare, nu pe itp_expiry_date: înainte, o mașină vândută
cu RCA-ul expirând în 4 zile — adică fix motivul #2 al ownerului — era
ULTIMUL rând din 17, fiindcă n-avea dată de ITP.

Căutarea caută și clientul, cum promitea caseta de doi ani."
```

---

## Task 5: Închiderea și anularea ei

**Files:**
- Create: `src/hooks/useInchideriAlerte.ts`
- Create: `src/hooks/__tests__/useInchideriAlerte.test.tsx`

**Interfaces:**
- Consumes: `AlertaDocument` (Task 4), masa `inchideri_alerte_documente` (Task 1)
- Produces:
  - `export function useInchideriAlerte(): { inchide: (a: AlertaDocument) => void; anuleaza: (idInchidere: string) => void; seScrie: boolean }`

- [x] **Step 1: Scrie testul care pică**

```tsx
// src/hooks/__tests__/useInchideriAlerte.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AlertaDocument } from '@/hooks/useAlertsPaginated';

/**
 * X-ul de pe o alertă: ce se scrie, și ce se ia înapoi.
 *
 * Două reguli care par mărunte și nu sunt:
 *
 * 1. Închiderea se scrie IMEDIAT, nu după ce trec secundele de „Anulează".
 *    Dacă am amâna, ar dispărea la închiderea filei, iar celălalt agent n-ar
 *    vedea-o — s-ar rupe promisiunea „X-ul e al firmei, tace pentru toți".
 * 2. Doi agenți care apasă X pe același rând nu trebuie să vadă o eroare
 *    roșie. Cursa nu e o greșeală, e răspunsul „deja e făcut".
 */

const apeluri: Array<{ masa: string; ce: string; date: unknown }> = [];
let raspunsInsert: { data: unknown; error: unknown } = {
  data: { id: 'inchidere-1' },
  error: null,
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (masa: string) => ({
      insert: (date: unknown) => {
        apeluri.push({ masa, ce: 'insert', date });
        return {
          select: () => ({
            maybeSingle: async () => raspunsInsert,
          }),
        };
      },
      delete: () => ({
        eq: (_col: string, val: string) => {
          apeluri.push({ masa, ce: 'delete', date: val });
          return Promise.resolve({ error: null });
        },
      }),
    }),
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ dealershipId: 'firma-1', user: { id: 'omul-1' } }),
}));

const toastSpion = { success: vi.fn(), error: vi.fn() };
vi.mock('sonner', () => ({ toast: toastSpion }));

const { useInchideriAlerte } = await import('@/hooks/useInchideriAlerte');

const ALERTA: AlertaDocument = {
  id: 'masina-1:itp',
  car_id: 'masina-1',
  tip: 'itp',
  data_expirare: '2026-09-05',
  zile_ramase: 20,
  stare: 'expira_curand',
  la_client: false,
  destinatar_id: null,
  client_nume: null,
  vanzare_id: null,
  data_vanzare: null,
  make: 'Audi',
  model: 'A4',
  year: 2023,
  stock_number: 'STK-1',
  vin: 'VIN1',
  status: 'available',
};

function invelis() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  apeluri.length = 0;
  toastSpion.success.mockClear();
  toastSpion.error.mockClear();
  raspunsInsert = { data: { id: 'inchidere-1' }, error: null };
});

describe('X-ul scrie faptul, nu mașina', () => {
  it('scrie toate cele cinci părți ale faptului', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));

    expect(apeluri[0].masa).toBe('inchideri_alerte_documente');
    expect(apeluri[0].date).toMatchObject({
      dealership_id: 'firma-1',
      car_id: 'masina-1',
      tip: 'itp',
      data_expirare: '2026-09-05',
      la_client: false,
      destinatar_id: null,
      inchis_de: 'omul-1',
    });
  });

  it('duce CARE om, când mașina e la client', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() =>
      result.current.inchide({
        ...ALERTA,
        la_client: true,
        destinatar_id: 'clientul-1',
        status: 'sold',
      })
    );
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));
    expect(apeluri[0].date).toMatchObject({ la_client: true, destinatar_id: 'clientul-1' });
  });
});

describe('cursa între doi agenți', () => {
  it('a doua apăsare nu arată nicio eroare roșie', async () => {
    raspunsInsert = { data: null, error: { code: '23505', message: 'duplicate key' } };
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.inchide(ALERTA));
    await waitFor(() => expect(apeluri.length).toBeGreaterThan(0));
    await waitFor(() => expect(toastSpion.error).not.toHaveBeenCalled());
  });
});

describe('Anulează', () => {
  it('șterge exact închiderea scrisă', async () => {
    const { result } = renderHook(() => useInchideriAlerte(), { wrapper: invelis() });
    act(() => result.current.anuleaza('inchidere-1'));
    await waitFor(() => expect(apeluri.some((a) => a.ce === 'delete')).toBe(true));
    const stergerea = apeluri.find((a) => a.ce === 'delete');
    expect(stergerea?.masa).toBe('inchideri_alerte_documente');
    expect(stergerea?.date).toBe('inchidere-1');
  });
});
```

- [x] **Step 2: Rulează testul, verifică falimentul**

```bash
npx vitest run src/hooks/__tests__/useInchideriAlerte.test.tsx
```
Așteptat: FAIL — `Failed to resolve import "@/hooks/useInchideriAlerte"`.

- [x] **Step 3: Scrie hook-ul**

```ts
// src/hooks/useInchideriAlerte.ts
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AlertaDocument } from '@/hooks/useAlertsPaginated';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * X-ul de pe o alertă — „am văzut treaba asta".
 *
 * ## Se scrie IMEDIAT
 *
 * Nu se amână până trec secundele de „Anulează". Dacă s-ar amâna, închiderea
 * ar dispărea la închiderea filei și celălalt agent n-ar vedea-o — s-ar rupe
 * promisiunea că X-ul e al firmei și tace pentru toți. „Anulează" e o
 * ștergere, nu o renunțare la scriere.
 *
 * ## Cursa nu e o eroare
 *
 * Doi agenți pot apăsa X pe același rând în aceeași secundă (lista stă în
 * cache 5 minute). Al doilea lovește cheia unică și primește `23505`. Ăsta nu
 * e un eșec — e răspunsul „deja e făcut". Se înghite tăcut, altfel omul ar
 * vedea o eroare roșie pentru o acțiune care a reușit.
 *
 * ## Trei chei, nu una
 *
 * Lista, cardurile KPI și cardul de pe tabloul de bord au chei de cache
 * DIFERITE. Un X trebuie să le invalideze pe toate trei, altfel tabloul de
 * bord rămâne cu numărul vechi până la 5 minute.
 */
export function useInchideriAlerte() {
  const { dealershipId, user } = useAuth();
  const queryClient = useQueryClient();

  const improspateazaTot = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.alerts });
    queryClient.invalidateQueries({ queryKey: queryKeys.alertsKpi(dealershipId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.itpRcaAlerts(dealershipId) });
  };

  const scrierea = useMutation({
    mutationFn: async (alerta: AlertaDocument) => {
      const { data, error } = await supabase
        .from('inchideri_alerte_documente')
        .insert({
          dealership_id: dealershipId,
          car_id: alerta.car_id,
          tip: alerta.tip,
          data_expirare: alerta.data_expirare,
          la_client: alerta.la_client,
          destinatar_id: alerta.destinatar_id,
          inchis_de: user?.id ?? null,
        })
        .select('id')
        .maybeSingle();

      // 23505 = altcineva a apucat-o înainte. Nu e o greșeală.
      if (error && (error as { code?: string }).code !== '23505') throw error;
      return (data as { id: string } | null)?.id ?? null;
    },
    onSuccess: (idInchidere) => {
      improspateazaTot();
      if (idInchidere) {
        toast.success('Alertă închisă', {
          description: 'Reapare dacă documentul se reînnoiește sau mașina își schimbă stăpânul.',
          action: {
            label: 'Anulează',
            onClick: () => stergerea.mutate(idInchidere),
          },
        });
      }
    },
    onError: (eroare: Error) => {
      toast.error('Nu am putut închide alerta', { description: eroare.message });
    },
  });

  const stergerea = useMutation({
    mutationFn: async (idInchidere: string) => {
      const { error } = await supabase
        .from('inchideri_alerte_documente')
        .delete()
        .eq('id', idInchidere);
      if (error) throw error;
    },
    onSuccess: () => {
      improspateazaTot();
      toast.success('Am adus alerta înapoi');
    },
    onError: (eroare: Error) => {
      toast.error('Nu am putut anula închiderea', { description: eroare.message });
    },
  });

  return {
    inchide: scrierea.mutate,
    anuleaza: stergerea.mutate,
    seScrie: scrierea.isPending || stergerea.isPending,
  };
}
```

- [x] **Step 4: Rulează testul, verifică reușita**

```bash
npx vitest run src/hooks/__tests__/useInchideriAlerte.test.tsx
```
Așteptat: PASS, 4 teste.

- [x] **Step 5: Comite**

```bash
git add src/hooks/useInchideriAlerte.ts src/hooks/__tests__/useInchideriAlerte.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(alerte): X-ul scrie faptul, iar Anulează îl ia înapoi

Se scrie IMEDIAT, nu după ce trec secundele: dacă s-ar amâna, închiderea ar
pieri la închiderea filei și celălalt agent n-ar vedea-o — s-ar rupe „X-ul e
al firmei". Anulează e o ștergere.

23505 se înghite tăcut: doi agenți pot apăsa X pe același rând (lista stă în
cache 5 minute), iar al doilea ar fi văzut o eroare roșie pentru o acțiune
care a reușit.

Invalidează TREI chei de cache, nu una — lista, cardurile KPI și cardul de pe
tabloul de bord au chei diferite.

4 teste."
```

---

## Task 6: Lista — un rând, o treabă, un X

**Files:**
- Modify: `src/components/alerts/AlertsList.tsx`
- Modify: `src/pages/alerts/AlertsIndex.tsx`

**Interfaces:**
- Consumes: `AlertaDocument`, `useAlertsPaginated` (Task 4), `useInchideriAlerte` (Task 5)

- [x] **Step 1: Citește fișierul actual**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
sed -n '1,80p' src/components/alerts/AlertsList.tsx
sed -n '270,440p' src/components/alerts/AlertsList.tsx
```
Reține: `CAR_STATUS_LABELS` (l.41-67), lățimile coloanelor (l.287), numărătoarea de jos (l.430), felierea client-side (l.151-157).

- [x] **Step 2: Schimbă coloanele tabelului**

Înlocuiește capetele „ITP/RCA", „ITP EXPIRĂ", „RCA EXPIRĂ" cu:

| cap | conținut | lățime |
|---|---|---|
| MAȘINĂ | `make model year` + `stock_number`/`vin` | 26% |
| DOCUMENT | `alerta.tip === 'itp' ? 'ITP' : 'RCA'` | 10% |
| EXPIRĂ | `data_expirare` formatată `d MMM yyyy` | 14% |
| STARE | `stare === 'expirat' ? 'Expirat' : \`${zile_ramase} zile\`` — roșu / galben | 12% |
| CLIENT | vezi pasul 3 | 18% |
| STATUS | eticheta stării mașinii | 10% |
| ACȚIUNI | ✏️ și ✕ | **10%** (era 8% — al treilea buton nu încăpea la 1366px) |

- [x] **Step 3: Coloana CLIENT — și cazul „nu știm cui"**

```tsx
{alerta.la_client ? (
  alerta.client_nume ? (
    <Link
      to={`/clienti/${alerta.destinatar_id}`}
      className="text-primary hover:underline"
      onClick={(e) => e.stopPropagation()}
    >
      {alerta.client_nume}
    </Link>
  ) : (
    /* Regulă de proiect: rândurile vechi se arată INCOMPLETE, nu goale.
       Măsurat: din 29 de mașini vândute, 22 n-au client ȘI n-au nicio
       vânzare — au intrat prin import, pe lângă flux. Alerta rămâne pe
       listă: poate omul știe cine e. */
    <span className="text-muted-foreground italic">client necunoscut</span>
  )
) : (
  <span className="text-muted-foreground">—</span>
)}
```

- [x] **Step 4: Click pe rând — vânzarea dacă e vândută, mașina dacă e în stoc**

```tsx
const undeDuce = alerta.vanzare_id ? `/vanzari/${alerta.vanzare_id}` : `/masini/${alerta.car_id}`;
```
⚠️ `alerta.car_id`, **nu** `alerta.id` — `id` e sintetic (`car_id:tip`).

- [x] **Step 5: Butonul X**

```tsx
const { inchide, seScrie } = useInchideriAlerte();
…
<Button
  variant="ghost"
  size="icon"
  className="h-8 w-8"
  disabled={seScrie}
  aria-label="Închide alerta"
  title="Am văzut — închide alerta"
  onClick={(e) => {
    e.stopPropagation();
    inchide(alerta);
  }}
>
  <X className="h-4 w-4" />
</Button>
```

- [x] **Step 6: Eticheta pentru `sold_pending`**

În `CAR_STATUS_LABELS` adaugă:
```tsx
sold_pending: { label: 'Contract semnat', className: 'bg-amber-100 text-amber-800 border-amber-200' },
```
🟥 Fără ea, fallback-ul o arată „Disponibil", **verde** — o mașină cu contract semnat scrie pe ecran că e liberă.

- [x] **Step 7: Numărătoarea de jos spune totalul real**

În `AlertsIndex.tsx`, ia `totalCount` din hook și dă-l mai departe:
```tsx
const { data: alerte, isLoading, hasMore, loadMore, totalCount } = useAlertsPaginated(filters);
…
<AlertsList alerte={alerte} totalCount={totalCount} … />
```
În `AlertsList.tsx`, textul de jos:
```tsx
Se afișează {alerte.length} din {totalCount ?? alerte.length} alerte
```

- [x] **Step 8: Verifică tipurile și testele**

```bash
npm run typecheck && npx vitest run
```
Așteptat: 0 erori de tip; toate testele verzi.

- [x] **Step 9: Comite**

```bash
git add src/components/alerts/AlertsList.tsx src/pages/alerts/AlertsIndex.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(alerte): un rând = o treabă, cu X pe el

Coloanele duble ITP/RCA dispar. O mașină cu amândouă documentele în fereastră
apare pe două rânduri — sunt două termene diferite și două lucruri de făcut.

Click pe o mașină vândută duce la VÂNZARE (de acolo vezi contextul întreg),
pe una din stoc la fișa mașinii. Navigarea e pe car_id, nu pe id: id-ul e
sintetic (car_id:tip).

Când mașina e vândută dar nu știm cui, scrie „client necunoscut", nu „—".
Măsurat: 22 din 29 de mașini vândute n-au client ȘI n-au nicio vânzare.

sold_pending capătă etichetă proprie: fallback-ul o arăta „Disponibil",
verde, pe o mașină cu contract semnat.

Numărătoarea de jos spune totalul real, nu câte rânduri s-au încărcat.

Coloana Acțiuni crește de la 8% la 10% — al treilea buton nu încăpea la
1366px."
```

---

## Task 7: Cardurile KPI numără pe vedere

**Files:**
- Modify: `src/components/alerts/AlertsKpiCards.tsx`

- [x] **Step 1: Înlocuiește interogările**

```tsx
const baza = () =>
  supabase
    .from('v_alerte_itp_rca')
    .select('*', { count: 'exact', head: true })
    .eq('dealership_id', dealershipId);

const [totalRes, itpRes, rcaRes] = await Promise.all([
  baza(),
  baza().eq('tip', 'itp').eq('stare', 'expirat'),
  baza().eq('tip', 'rca').eq('stare', 'expirat'),
]);
```

🟥 Dispar `const today = new Date().toISOString()…` și `in30` — nu se mai
socotește nicio dată în browser. `< azi` vine din `stare`.

- [x] **Step 2: Scoate cardul „ITP + RCA Expirate"**

Numără *mașini*, într-o listă de *alerte* — a treia unitate de măsură pe
același ecran. Owner-ul a cerut un singur număr, fără despărțiri.

- [x] **Step 3: Verifică pe date reale că lista și cardurile spun același lucru**

```sql
select
  (select count(*) from public.v_alerte_itp_rca) as total_card,
  (select count(*) from public.v_alerte_itp_rca where tip='itp' and stare='expirat') as itp_expirate,
  (select count(*) from public.v_alerte_itp_rca where tip='rca' and stare='expirat') as rca_expirate;
```
Compară cu ce arată ecranul.

- [x] **Step 4: Comite**

```bash
git add src/components/alerts/AlertsKpiCards.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "fix(alerte): cardurile numără pe aceeași sursă ca lista

Nu se mai socotește nicio dată în browser. „Expirat" vine din coloana `stare`
a vederii, deci cu `< azi`, nu `<= azi` — mașina care expiră azi e încă bună
azi. Măsurat: `<= azi` dădea 5, `< azi` dă 4.

Cardul „ITP + RCA Expirate" se scoate: numără mașini, într-o listă de alerte."
```

---

## Task 8: Cardul de pe tabloul de bord

**Files:**
- Modify: `src/components/dashboard/AlertsItpRcaCard.tsx`

- [x] **Step 1: Înlocuiește interogarea**

```tsx
const { data, error } = await supabase
  .from('v_alerte_itp_rca')
  .select('id, car_id, tip, data_expirare, zile_ramase, stare, make, model, stock_number, la_client, client_nume')
  .eq('dealership_id', dealershipId)
  .order('data_expirare', { ascending: true })
  .limit(5);
```

🟥 **Dispare `.neq('status', 'sold')`.** Ăsta desființa motivul #2 al
owner-ului: cardul nu arăta NICIODATĂ o mașină la client, iar cardul e toată
înștiințarea.

🟥 **Dispare hotarul de jos de 6 luni** (`sixMonthsAgo`) — ce a expirat demult
tot trebuie văzut.

🟥 **Dispare `getAlertLevel`** din fișier — culoarea vine din `stare`.

- [x] **Step 2: Verifică**

```bash
npm run typecheck && npx vitest run
```

- [x] **Step 3: Comite**

```bash
git add src/components/dashboard/AlertsItpRcaCard.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "fix(tablou): cardul arată și mașinile de la clienți

Avea .neq('status','sold') — deci NU arăta niciodată o mașină vândută. Iar
cardul e toată înștiințarea, de când modulul nu mai trimite notificări. Cu el
acolo, motivul #2 al ownerului (sună clientul înainte să-i expire ITP-ul) nu
era livrat deloc.

Pleacă și hotarul de jos de 6 luni — ce a expirat demult tot trebuie văzut —
și socoteala proprie a culorilor: vin din vedere, ca peste tot."
```

---

## Task 9: Curățenia filtrelor

**Files:**
- Modify: `src/components/alerts/AlertsFilters.tsx`

- [x] **Step 1: Scoate cele patru randări**

🟥 Fiecare filtru e randat de **DOUĂ** ori: o dată în sertarul de telefon, o
dată în bara de calculator. Cine scoate doar prima pereche lasă filtrele pe
calculator.

- „Status mașină" — mobil `:139-157`, desktop `:218-233`
- „Introdusă de" — mobil `:159-176`, desktop `:235-249`

- [x] **Step 2: Scoate codul rămas mort**

`activeFilterCount` (`:46-50`), `handleAgentChange` (`:54-56`),
`handleCarStatusChange` (`:70-75`), importul `useTeamMembers` (`:22`).

- [x] **Step 3: Filtrul ITP/RCA trimite acum litere mici**

`documentType` a devenit `'itp' | 'rca'` (coloana `tip` din vedere), nu
`'ITP' | 'RCA'`. Schimbă `SelectItem value` și tipul.

- [x] **Step 4: Verifică**

```bash
npm run typecheck && npx vitest run && npx biome check src/components/alerts/
```
Așteptat: 0 erori de tip, teste verzi, biome curat (fără importuri nefolosite).

- [x] **Step 5: Comite**

```bash
git add src/components/alerts/AlertsFilters.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "refactor(alerte): o listă, nu un panou de comandă

Ies două filtre, fiecare randat de DOUĂ ori (telefon + calculator): „Status
mașină" — coloana Status de pe rând o spune deja — și „Introdusă de", fiindcă
cine a tastat mașina n-are legătură cu expirarea actelor ei.

Plus codul rămas mort după ele."
```

---

## Task 10: Ceasul, peste tot

**Files:**
- Modify: `src/components/cars/ItpRcaBadge.tsx`
- Modify: `src/pages/cars/CarsIndex.tsx`
- Create: `src/test/alerteleAuUnSingurCeas.test.ts`

- [x] **Step 1: Scrie paza care pică**

```ts
// src/test/alerteleAuUnSingurCeas.test.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Un singur ceas, și niciun ecran nu-și mai numără zilele singur.
 *
 * Erau patru ceasuri. Aceeași mașină apărea roșie pe etichetă, portocalie pe
 * tabloul de bord și expirată în cardurile de sus. Două dintre ele socoteau pe
 * ora Greenwich, două pe fusul laptopului.
 *
 * ⚠️ Comentariile se taie înainte de căutare — altfel explicațiile de mai sus
 * ar aprinde singure alarma. Greșeală făcută de două ori în acest depozit.
 *
 * ⚠️ Se caută DOUĂ forme, nu una. `toISOString()` era vinovatul de pe ecranul
 * de alerte, dar în Stoc vinovatul era `new Date('2026-08-16')`, care parsează
 * la miezul nopții GREENWICH. Un test scris doar după prima formă ar trece cu
 * bugul înăuntru.
 */

const RADACINA = join(__dirname, '..', '..');

function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FISIERE_CARE_NU_MAI_SOCOTESC = [
  'src/components/alerts/AlertsKpiCards.tsx',
  'src/components/alerts/AlertsList.tsx',
  'src/components/dashboard/AlertsItpRcaCard.tsx',
  'src/hooks/useAlertsPaginated.ts',
  'src/pages/cars/CarsIndex.tsx',
  'src/components/cars/ItpRcaBadge.tsx',
];

describe('un singur ceas', () => {
  for (const cale of FISIERE_CARE_NU_MAI_SOCOTESC) {
    const cod = doarCodul(readFileSync(join(RADACINA, cale), 'utf8'));

    it(`${cale} nu întreabă ora Greenwich ce zi e azi`, () => {
      expect(cod).not.toContain('toISOString()');
    });

    it(`${cale} nu parsează o dată ca miez de noapte Greenwich`, () => {
      // `new Date('2026-08-16')` → miezul nopții UTC. Forma cu variabilă e la
      // fel de vinovată: `new Date(car.itp_expiry_date)`.
      expect(cod).not.toMatch(/new Date\(\s*[a-zA-Z_$][\w.$?]*\s*\)/);
      expect(cod).not.toMatch(/new Date\(\s*['"`]\d{4}-\d{2}-\d{2}/);
    });
  }

  it('pragul de 30 de zile e scris o singură dată în tot codul', () => {
    const ajutor = doarCodul(
      readFileSync(join(RADACINA, 'src/lib/documenteMasinii/expirare.ts'), 'utf8')
    );
    expect(ajutor).toContain('ZILE_PRAG_ALERTA = 30');

    for (const cale of FISIERE_CARE_NU_MAI_SOCOTESC) {
      const cod = doarCodul(readFileSync(join(RADACINA, cale), 'utf8'));
      expect(cod, `${cale} își scrie singur pragul`).not.toMatch(/<=\s*30\b/);
      expect(cod, `${cale} mai are banda de 60`).not.toMatch(/<=\s*60\b/);
    }
  });
});
```

- [x] **Step 2: Rulează, verifică falimentul**

```bash
npx vitest run src/test/alerteleAuUnSingurCeas.test.ts
```
Așteptat: FAIL pe `ItpRcaBadge.tsx` (are `<= 30`, `<= 60`, `new Date()`) și pe
`CarsIndex.tsx` (`new Date(car.itp_expiry_date)`).

- [x] **Step 3: Repară `ItpRcaBadge.tsx`**

Înlocuiește `getAlertLevel` cu ajutorul comun:
```tsx
import { stareaDocumentului } from '@/lib/documenteMasinii/expirare';

type AlertLevel = 'expired' | 'critical' | 'ok';

function getAlertLevel(expiryDate: string | null): AlertInfo | null {
  const stare = stareaDocumentului(expiryDate);
  if (!stare) return null;
  if (stare.stare === 'expirat') return { level: 'expired', daysLeft: stare.zileRamase };
  if (stare.stare === 'expira_curand') return { level: 'critical', daysLeft: stare.zileRamase };
  return { level: 'ok', daysLeft: stare.zileRamase };
}
```
Scoate `'warning'` din `AlertLevel`, din `levelConfig` și din `textColorClass`
— banda galbenă de 60 de zile dispare. Scoate importul `differenceInCalendarDays`.

- [x] **Step 4: Repară `CarsIndex.tsx`**

```tsx
import { stareaDocumentului } from '@/lib/documenteMasinii/expirare';
…
result = result.filter((car) => {
  const itp = stareaDocumentului(car.itp_expiry_date);
  const rca = stareaDocumentului(car.rca_expiry_date);
  return alertFilters.some((filter) => {
    switch (filter) {
      case 'itp_expired': return itp?.stare === 'expirat';
      case 'itp_30':      return itp?.stare === 'expira_curand';
      case 'rca_expired': return rca?.stare === 'expirat';
      case 'rca_30':      return rca?.stare === 'expira_curand';
      default:            return false;
    }
  });
});
```
Scoate `const now = new Date()` și `const in30 = …`.

- [x] **Step 5: Rulează, verifică reușita**

```bash
npx vitest run src/test/alerteleAuUnSingurCeas.test.ts && npm run typecheck
```
Așteptat: PASS; 0 erori de tip.

- [x] **Step 6: Comite**

```bash
git add src/components/cars/ItpRcaBadge.tsx src/pages/cars/CarsIndex.tsx src/test/alerteleAuUnSingurCeas.test.ts
git -c user.email=stanoiloren20@gmail.com commit -m "fix(ceas): niciun ecran nu-și mai numără singur zilele

Eticheta pierde banda galbenă de 60 de zile și folosește ajutorul comun.

CarsIndex compara new Date('2026-08-16') — miezul nopții GREENWICH — cu ora
locală de acum. De la ora 3 dimineața, o mașină cu ITP-ul valabil azi era
filtrată ca „expirată". Aceeași mașină, aceeași zi, alt răspuns după ora 3.

Paza caută DOUĂ forme, nu una: toISOString() era vinovatul de pe alerte, dar
în Stoc vinovatul era new Date(dataCaSir). Un test scris doar după prima ar
fi trecut cu bugul înăuntru."
```

---

## Task 11: Comutatoarele fantomă din Setări

**Files:**
- Modify: `src/pages/settings/sections/NotificationsSection.tsx`

- [x] **Step 1: Scoate grupa „Mașini"**

Din `CATEGORIES` scoate blocul cu `itp_expiring` și `rca_expiring` (`:141-147`),
și cele două chei din `TOGGLE_KEYS` și din `ChannelKey`.

Un comutator care nu face nimic e mai rău decât niciun comutator: omul crede
că e anunțat și nu e. Măsurat: **0 notificări** de tipurile astea, de când
există produsul.

⚠️ **Nu** scoate celelalte 11 — 10 dintre ele sunt legate corect (zerourile
lor înseamnă doar că evenimentul nu s-a produs încă). Al 11-lea, „Task
depășit", e tot fantomă, dar nu e treaba acestui plan.

- [x] **Step 2: Verifică**

```bash
npm run typecheck && npx vitest run && npx biome check src/pages/settings/
```

- [x] **Step 3: Comite**

```bash
git add src/pages/settings/sections/NotificationsSection.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "fix(setări): scot cele două comutatoare care n-au sunat niciodată

„ITP expiră" și „RCA expiră" erau pornite din fabrică și n-au trimis nimic —
zero notificări de tipurile astea, de când există produsul. Iar acum nici nu
vor trimite: modulul nu mai trimite notificări, tabloul de bord e
înștiințarea.

Celelalte 11 rămân: 10 sunt legate corect, iar zerourile lor înseamnă doar că
evenimentul nu s-a produs încă."
```

---

## Task 12: Verificarea finală, pe viu

- [x] **Step 1: Tot lanțul de verificare**

```bash
cd /home/lrn/Projects/CRM/dealership-companion
npm run typecheck
npx vitest run
npx biome check src/
python3 scripts/verifica-registrul-migrarilor.py
python3 scripts/verifica-registrul-pastrarii.py
```
Așteptat: 0 erori de tip; toate testele verzi (citează linia de rezumat);
biome curat; ambele registre cod 0.

- [x] **Step 2: Pornește serverul și verifică în browser**

```bash
npm run dev
```
Pe `http://localhost:8080`, cu Brave DevTools MCP, verifică **fără nicio
eroare de consolă**:

1. `/alerte` — un rând per document; o mașină cu ITP și RCA în fereastră apare
   de două ori; sortarea are cele mai apropiate termene sus.
2. Apasă **X** pe un rând → dispare, apare mesajul cu „Anulează".
3. Apasă **Anulează** → rândul e înapoi.
4. Apasă X din nou, apoi reîncarcă pagina → rândul rămâne dispărut.
5. Numărul din cardurile de sus scade cu 1 după X.
6. `/` (tabloul de bord) — cardul ITP/RCA arată același număr, **și** mașini
   vândute.
7. Click pe o mașină vândută → duce la vânzare. Pe una din stoc → la mașină.
8. `/setari` → Notificări: nu mai există „ITP expiră" / „RCA expiră".
9. `/masini` → filtrele „ITP expirat" / „ITP expiră în 30 zile" încă merg.

- [x] **Step 3: Control pe viu al tabelului de adevăr**

Pe o mașină de probă, cu `mcp__supabase__execute_sql`:

```sql
-- 1. schimbă data → alerta trebuie să reapară
update public.cars set itp_expiry_date = itp_expiry_date + 1
where id = '<mașina de probă>';
select count(*) from public.v_alerte_itp_rca where car_id = '<mașina de probă>';
```
Așteptat: rândul e din nou acolo, deși fusese închis.

```sql
-- 2. vinde mașina → alerta trebuie să reapară, cu la_client = true
update public.cars set status = 'sold', sold_to = '<un client>'
where id = '<mașina de probă>';
select tip, la_client, destinatar_id from public.v_alerte_itp_rca where car_id = '<mașina de probă>';
```
Așteptat: `la_client = true`, `destinatar_id` completat.

⚠️ Fă-le într-o tranzacție dată înapoi sau pe o mașină de unică folosință, și
**șterge urmele la final**.

- [x] **Step 4: Comite și publică**

```bash
mcp__gitnexus__detect_changes  (repo: primkron-crm, scope: all)
git push
```
Verifică apoi că publicarea pe Vercel ajunge **Ready**.

---

## Auto-verificare a planului

**Acoperirea specului:**

| cerință din spec | sarcina |
|---|---|
| D1 — rând = alertă | Task 2 (vederea), Task 6 (ecranul) |
| D1 — un prag, 30 | Task 3 (`ZILE_PRAG_ALERTA`), Task 10 (paza) |
| D1 — un ceas, în bază, ora României | Task 2, Task 3, Task 10 |
| D2 — cheia faptului, cele cinci părți | Task 1, Task 5 |
| D2 — `destinatar_id` pentru al doilea cumpărător | Task 1, Task 5 |
| D2 — `on conflict do nothing` | Task 5 |
| D2 — „Anulează" scrie imediat, șterge la anulare | Task 5 |
| D2 — `on delete cascade` | Task 1 |
| D3 — `coalesce(status,'') = 'sold'`, prin negație | Task 2 |
| D4 — click pe vânzare / mașină | Task 6 |
| D4 — „client necunoscut" | Task 6 |
| D4 — filtrele scoase × 2 randări + cod mort | Task 9 |
| D4 — căutarea caută clientul | Task 4 |
| D4 — total real, etichetă `sold_pending`, coloană mai lată | Task 6 |
| D5 — cardul arată vândutele, fără hotarul de 6 luni | Task 8 |
| D5 — comutatoarele scoase | Task 11 |
| D6 — vederea `security_invoker`, `id` sintetic | Task 2 |
| Ce se atinge — unique pe `cars`, index, registrul păstrării | Task 1 |
| Ce se atinge — indecșii fără `status <> 'sold'` | Task 2 |
| Ce se atinge — trei chei de cache | Task 5 |
| Probe 1-11 | Task 1, 2, 3, 5, 10, 12 |

**Fără locuri goale:** fiecare pas are comanda sau codul lui.

**Potrivirea numelor:** `AlertaDocument` (Task 4) e folosit în Task 5 și 6;
`stareaDocumentului` / `ziuaDeAzi` / `ZILE_PRAG_ALERTA` (Task 3) în Task 10;
`useInchideriAlerte` (Task 5) în Task 6; vederea `v_alerte_itp_rca` (Task 2)
în Task 4, 7, 8.
