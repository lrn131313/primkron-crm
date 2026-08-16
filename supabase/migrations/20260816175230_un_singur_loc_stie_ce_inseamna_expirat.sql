-- Un singur loc, în bază, care ştie ce înseamnă „expirat" şi „expiră curând".
--
-- De ce: filtrele „ITP expirat" / „RCA expiră în 30 zile" din Stoc se aplicau
-- în BROWSER, peste maşinile deja aduse de la server (25 din 48). Probat pe
-- TEST DEALERSHIP SRL: intri pe /masini, bifezi „ITP expirat" şi scrie
-- „Nicio maşină nu corespunde filtrelor", deşi sunt 3. Dai mai întâi până la
-- ultima pagină, se încarcă toate 48, bifezi din nou — apar cele 3.
-- Comparaţie: ai cerut „arată-mi facturile neplătite", iar omul s-a uitat doar
-- prin primul sertar şi ţi-a spus că n-ai nicio factură neplătită.
--
-- Reparaţia: filtrul pleacă la server. Ca să poată pleca, serverul trebuie să
-- ştie el ce e „expirat" — deci regula se mută aici, unde stă deja şi pentru
-- ecranul de alerte. Un singur ceas, un singur prag, o singură definiţie.

-- ── Ceasul ───────────────────────────────────────────────────────────────────
-- O zi de expirare a unui act e o zi din calendarul ROMÂNESC. Nu ora
-- Greenwich, nu fusul laptopului patronului plecat în Spania.
create or replace function public.ziua_din_romania()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Europe/Bucharest')::date $$;

comment on function public.ziua_din_romania() is
  'Ce zi e azi în România. Singurul ceas al alertelor de documente.';

-- ── Pragul ───────────────────────────────────────────────────────────────────
-- Acelaşi număr pentru ITP şi RCA (hotărâre owner). Scris o singură dată în
-- SQL; perechea lui din TypeScript e ZILE_PRAG_ALERTA din
-- src/lib/documenteMasinii/expirare.ts, probată că dă acelaşi răspuns.
create or replace function public.zile_prag_alerta()
returns integer
language sql
immutable
set search_path = ''
as $$ select 30 $$;

comment on function public.zile_prag_alerta() is
  'De la câte zile înainte de expirare se face gălăgie. Un singur număr.';

-- ── Regula ───────────────────────────────────────────────────────────────────
-- ⚠️ Ziua de expirare e ULTIMA zi bună. Un act care expiră AZI e încă valabil
-- azi, deci „expira_curand" cu 0 zile rămase, nu „expirat". Măsurat: cu
-- `<= azi` ieşeau 5 maşini cu ITP expirat, cu `< azi` ies 4 — diferenţa era
-- chiar VW Tiguanul cu ITP-ul pe 16 august.
create or replace function public.starea_documentului(p_data date)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_data is null then null
    when p_data < public.ziua_din_romania() then 'expirat'
    when p_data <= public.ziua_din_romania() + public.zile_prag_alerta() then 'expira_curand'
    else 'in_regula'
  end
$$;

comment on function public.starea_documentului(date) is
  'expirat | expira_curand | in_regula | null (fără dată). Singura definiţie.';

-- ── Cele două coloane calculate ──────────────────────────────────────────────
-- PostgREST le vede ca pe nişte coloane obişnuite ale mesei `cars`, deci
-- browserul poate cere direct `?itp_stare=eq.expirat` şi serverul răspunde
-- căutând în TOATE maşinile, nu doar în cele deja încărcate.
-- ⚠️ Nu intră în `select=*` — trebuie cerute pe nume. Pentru filtrare nu e
-- nevoie să fie cerute.
create or replace function public.itp_stare(c public.cars)
returns text
language sql
stable
set search_path = ''
as $$ select public.starea_documentului(c.itp_expiry_date) $$;

create or replace function public.rca_stare(c public.cars)
returns text
language sql
stable
set search_path = ''
as $$ select public.starea_documentului(c.rca_expiry_date) $$;

comment on function public.itp_stare(public.cars) is
  'Coloană calculată pentru PostgREST: starea ITP-ului maşinii.';
comment on function public.rca_stare(public.cars) is
  'Coloană calculată pentru PostgREST: starea RCA-ului maşinii.';

-- ── Vederea alertelor foloseşte aceleaşi funcţii ─────────────────────────────
-- Altfel ar exista două definiţii SQL ale aceluiaşi lucru, iar peste şase luni
-- una s-ar schimba fără cealaltă. Exact clasa de bug notată în acest depozit
-- sub „acelaşi număr în două locuri".
--
-- Ce NU se schimbă: coloanele, ordinea lor, tipurile, security_invoker.
-- Hotarul ferestrei rămâne scris ca o comparaţie pe dată (`<= azi + prag`),
-- nu ca apel de funcţie pe fiecare rând, ca planificatorul să-l poată folosi.
create or replace view public.v_alerte_itp_rca
with (security_invoker = true) as
with azi as (
  select public.ziua_din_romania() as d
)
select
  c.id::text || ':' || doc.tip                      as id,
  c.id                                              as car_id,
  c.dealership_id,
  doc.tip,
  doc.data_expirare,
  doc.data_expirare - azi.d                          as zile_ramase,
  public.starea_documentului(doc.data_expirare)      as stare,
  coalesce(c.status, '') = 'sold'                    as la_client,
  case when coalesce(c.status, '') = 'sold' then c.sold_to else null::uuid end as destinatar_id,
  coalesce(
    nullif(btrim(cl.company_name), ''),
    nullif(btrim(concat_ws(' ', cl.first_name, cl.last_name)), '')
  )                                                  as client_nume,
  v.id                                               as vanzare_id,
  coalesce(v.actual_delivery_date, (c.sold_at at time zone 'Europe/Bucharest')::date) as data_vanzare,
  c.make,
  c.model,
  c.year,
  c.stock_number,
  c.vin,
  c.status
from public.cars c
cross join azi
cross join lateral (
  values ('itp'::text, c.itp_expiry_date), ('rca'::text, c.rca_expiry_date)
) as doc(tip, data_expirare)
left join public.customers cl
  on cl.id = case when coalesce(c.status, '') = 'sold' then c.sold_to else null::uuid end
left join lateral (
  select s.id, s.actual_delivery_date
  from public.sales s
  where s.car_id = c.id and s.status = 'livrat' and s.deleted_at is null
  order by s.actual_delivery_date desc nulls last, s.created_at desc
  limit 1
) v on true
where c.deleted_at is null
  and doc.data_expirare is not null
  and doc.data_expirare <= azi.d + public.zile_prag_alerta()
  and not exists (
    select 1
    from public.inchideri_alerte_documente i
    where i.car_id = c.id
      and i.tip = doc.tip
      and i.data_expirare = doc.data_expirare
      and i.la_client = (coalesce(c.status, '') = 'sold')
      and i.destinatar_id is not distinct from
          case when coalesce(c.status, '') = 'sold' then c.sold_to else null::uuid end
  );
