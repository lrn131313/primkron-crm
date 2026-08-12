-- Lista de mesaje sare firmele care n-au ce pierde.
--
-- O singura conditie in plus fata de migrarea `registrul_emailurilor_de_inactivitate`:
-- `firma_are_ceva_de_pierdut(d.id)`. Restul functiei e neatins.
--
-- Masurat dupa aplicare: 2 firme numara spre stergere, 0 mesaje ar pleca azi.
-- Amandoua sunt cochilii, deci nimeni nu primeste un avertisment despre zero date.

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
      -- 🟥 Nu scriem cuiva despre date pe care nu le are. Masurat 12 aug 2026:
      -- ambele firme care numarau erau cochilii cu zero masini si zero clienti.
      and public.firma_are_ceva_de_pierdut(d.id)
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
  where pa.email is not null and pa.email <> ''
  order by a.zile desc
$function$;

revoke all on function public.cui_ii_scriem_azi() from public, anon, authenticated;
grant execute on function public.cui_ii_scriem_azi() to service_role;
