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
