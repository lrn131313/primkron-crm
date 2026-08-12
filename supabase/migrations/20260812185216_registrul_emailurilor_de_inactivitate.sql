-- Registrul mesajelor de inactivitate + lista „cui ii scriem azi".

create table if not exists public.emailuri_inactivitate (
  id            uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references public.dealerships(id) on delete cascade,
  -- Momentul in care a pornit numaratoarea. E IDENTITATEA ciclului: daca omul
  -- reactiveaza si apoi pierde abonamentul din nou, `inactiv_din` e altul, deci
  -- toate mesajele pleaca din nou, de la capat. Fara sa stergem nimic.
  ciclu_din     timestamptz not null,
  ziua          smallint not null check (ziua in (14, 30, 60, 83, 89, 90)),
  -- 'trimis' = a plecat. 'sarit' = pragul a fost depasit fara sa apucam sa
  -- trimitem (treaba de noapte oprita), si nu mai are rost sa plece acum.
  starea        text not null check (starea in ('trimis', 'sarit')),
  catre         text,
  resend_id     text,
  creat_la      timestamptz not null default now(),
  unique (dealership_id, ciclu_din, ziua)
);

comment on table public.emailuri_inactivitate is
  'Ce mesaj de inactivitate a plecat, catre cine si in ce ciclu. Cheia (firma, ciclu_din, ziua) e tot ce impiedica un al doilea mesaj identic.';

create index if not exists idx_emailuri_inactivitate_firma
  on public.emailuri_inactivitate (dealership_id, ciclu_din);

alter table public.emailuri_inactivitate enable row level security;
-- Fara nicio politica: numai `service_role` (care ocoleste RLS) atinge masa.
-- Nu e treaba niciunui dealer sa vada programul de mesaje.


create or replace function public.cui_ii_scriem_azi()
returns table (
  dealership_id  uuid,
  nume_firma     text,
  ciclu_din      timestamptz,
  zile_inactiv   integer,
  ziua           smallint,
  sarite         smallint[],
  email_patron   text,
  nume_patron    text,
  plan_code      text,
  masini         integer,
  clienti        integer,
  contracte      integer,
  facturi        integer
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with praguri as (select unnest(array[14, 30, 60, 83, 89, 90]::smallint[]) as prag),
  firme as (
    select d.id, d.company_name, d.inactiv_din,
           -- Zile SCURSE, nu zile de calendar: numaram de la momentul real al
           -- expirarii. De aceea fusul orar nu conteaza aici.
           floor(extract(epoch from (now() - d.inactiv_din)) / 86400)::int as zile
    from public.dealerships d
    where d.inactiv_din is not null
  ),
  candidate as (
    select f.id, f.company_name, f.inactiv_din, f.zile, p.prag
    from firme f
    join praguri p on p.prag <= f.zile
    where not exists (
      select 1 from public.emailuri_inactivitate e
      where e.dealership_id = f.id
        and e.ciclu_din = f.inactiv_din
        and e.ziua = p.prag
    )
  ),
  ales as (
    -- Un singur mesaj pe zi si pe firma: cel mai MARE prag atins si netrimis.
    -- Restul se noteaza ca sarite, ca sa nu iasa maine trei mesaje deodata.
    select c.id, c.company_name, c.inactiv_din, c.zile,
           max(c.prag) as ziua,
           array_agg(c.prag order by c.prag)
             filter (where c.prag < (select max(c2.prag) from candidate c2 where c2.id = c.id))
             as sarite
    from candidate c
    group by c.id, c.company_name, c.inactiv_din, c.zile
  ),
  patron as (
    select p.dealership_id, p.email, p.full_name,
           row_number() over (partition by p.dealership_id order by p.created_at) as rn
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'owner'
  )
  select a.id, a.company_name, a.inactiv_din, a.zile, a.ziua,
         coalesce(a.sarite, array[]::smallint[]),
         pa.email, pa.full_name,
         (select sp.code::text from public.subscriptions s
            join public.subscription_plans sp on sp.id = s.plan_id
           where s.dealership_id = a.id order by s.created_at desc limit 1),
         (select count(*)::int from public.cars      x where x.dealership_id = a.id and x.deleted_at is null),
         (select count(*)::int from public.customers x where x.dealership_id = a.id and x.deleted_at is null),
         (select count(*)::int from public.contracts x where x.dealership_id = a.id and x.deleted_at is null),
         (select count(*)::int from public.invoices  x where x.dealership_id = a.id and x.deleted_at is null)
  from ales a
  join patron pa on pa.dealership_id = a.id and pa.rn = 1
  -- Fara adresa nu avem cui scrie. Firma ramane in numaratoare; o raporteaza
  -- `firme_fara_patron()`, ca sa nu dispara in tacere.
  where pa.email is not null and pa.email <> ''
  order by a.zile desc
$function$;

comment on function public.cui_ii_scriem_azi() is
  'Cine merita azi un mesaj de inactivitate, calculat din starea bazei — nu dintr-o coada de programari. Daca omul plateste intre timp, `inactiv_din` dispare si nu mai apare aici, fara sa stergem nimic.';

revoke all on function public.cui_ii_scriem_azi() from public, anon, authenticated;
grant execute on function public.cui_ii_scriem_azi() to service_role;


create or replace function public.firme_fara_patron()
returns table (dealership_id uuid, nume_firma text, zile_inactiv integer)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select d.id, d.company_name,
         floor(extract(epoch from (now() - d.inactiv_din)) / 86400)::int
  from public.dealerships d
  where d.inactiv_din is not null
    and not exists (
      select 1 from public.profiles p
      join public.user_roles ur on ur.user_id = p.id and ur.role = 'owner'
      where p.dealership_id = d.id and p.email is not null and p.email <> ''
    )
$function$;

comment on function public.firme_fara_patron() is
  'Firme care numara spre stergere dar n-au niciun patron cu adresa de e-mail. Nu li se poate trimite niciun avertisment — deci nu au voie sa fie sterse in tacere.';

revoke all on function public.firme_fara_patron() from public, anon, authenticated;
grant execute on function public.firme_fara_patron() to service_role;


create or replace function public.noteaza_mesajul_de_inactivitate(
  p_dealership_id uuid,
  p_ciclu_din     timestamptz,
  p_ziua          smallint,
  p_catre         text,
  p_resend_id     text default null,
  p_sarite        smallint[] default array[]::smallint[]
)
returns void
language sql
volatile
security definer
set search_path to 'public', 'pg_temp'
as $function$
  insert into public.emailuri_inactivitate (dealership_id, ciclu_din, ziua, starea, catre, resend_id)
  select p_dealership_id, p_ciclu_din, p_ziua, 'trimis', p_catre, p_resend_id
  union all
  select p_dealership_id, p_ciclu_din, s, 'sarit', null, null
  from unnest(p_sarite) as s
  on conflict (dealership_id, ciclu_din, ziua) do nothing;
$function$;

comment on function public.noteaza_mesajul_de_inactivitate(uuid, timestamptz, smallint, text, text, smallint[]) is
  'Scrie in registru ce a plecat si ce s-a sarit, intr-un singur pas. `on conflict do nothing` face apelul repetabil: o reincercare nu produce un al doilea rand.';

revoke all on function public.noteaza_mesajul_de_inactivitate(uuid, timestamptz, smallint, text, text, smallint[]) from public, anon, authenticated;
grant execute on function public.noteaza_mesajul_de_inactivitate(uuid, timestamptz, smallint, text, text, smallint[]) to service_role;
