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
-- trei zile, și fiindcă hotarul făcea parte din cheia de cache, nici măcar
-- reîmprospătarea nu-l schimba.
--
-- ⚠️ Nu se poate `ALTER VIEW … SET timezone` (merge doar pe funcții), deci fusul
-- se scrie explicit în corp.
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
  'Un rând = o alertă (mașină + document). Ceasul e ora României, calculat aici. Închiderile sunt deja excluse. `id` e sintetic (car_id:tip) fiindcă o mașină poate avea ITP și RCA pe aceeași dată.';
