-- Poarta stergerii: cine se sterge azi, si de ce NU se sterge cine nu se sterge.
--
-- 🟥 Se intorc TOATE firmele de peste 90 de zile, nu doar cele care pot pleca.
-- Fiecare vine cu lista motivelor care o opresc. Un raport care ascunde ce n-a
-- mers e mai rau decat unul lung: omul repara o piedica, mai ruleaza o data, si
-- da peste urmatoarea.
--
-- Conditiile, toate obligatorii:
--   · 90 de zile implinite;
--   · arhiva e GATA — nu „in lucru", nu „esuat". Fara arhiva, stergerea i-ar
--     distruge omului conformitatea (Legea 82/1991 art. 25 ii cere sa pastreze
--     documentele cinci ani);
--   · avertismentele de la ziua 83 SI 89 au plecat;
--   · firma are un patron cu adresa de e-mail. Cine n-a putut fi avertizat nu
--     se sterge — asta e si motivul pentru care `firme_fara_patron()` exista.
--
-- O firma care n-are nimic de pierdut nu primeste arhiva si nu primeste mesaje,
-- deci nu trece de poarta. Asta e voit: n-are ce sa se stearga la ea, si o
-- cochilie ramasa in picioare nu face rau nimanui.

create or replace function public.cine_se_sterge_azi()
returns table(
  dealership_id uuid,
  ciclu_din     timestamptz,
  zile          integer,
  cui           text,
  denumire      text,
  owner_user_id uuid,
  owner_email   text,
  arhiva_id     uuid,
  arhiva        jsonb,
  poate         boolean,
  opreliste     text[]
)
language sql
stable
security definer
set search_path to ''
as $function$
  with patron as (
    select p.dealership_id, p.id as user_id, p.email,
           row_number() over (partition by p.dealership_id order by p.created_at) as rn
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'owner'
  ),
  firme as (
    select d.id, d.inactiv_din, d.cui, d.company_name,
           public.zile_de_inactivitate(d.inactiv_din) as zile,
           pa.user_id, pa.email,
           a.id as arhiva_id, a.stare as arhiva_stare, a.parti, a.marime, a.numar_fisiere,
           public.firma_are_ceva_de_pierdut(d.id) as are_ce_pierde,
           exists (select 1 from public.emailuri_inactivitate e
                    where e.dealership_id = d.id and e.ciclu_din = d.inactiv_din and e.ziua = 83) as spus_83,
           exists (select 1 from public.emailuri_inactivitate e
                    where e.dealership_id = d.id and e.ciclu_din = d.inactiv_din and e.ziua = 89) as spus_89
    from public.dealerships d
    left join patron pa on pa.dealership_id = d.id and pa.rn = 1
    left join public.arhive_dealeri a
           on a.dealership_id = d.id and a.ciclu_din = d.inactiv_din
    where d.deleted_at is null
      and d.inactiv_din is not null
      and public.zile_de_inactivitate(d.inactiv_din) >= 90
  ),
  cu_opreliste as (
    select f.*,
      array_remove(array[
        case when not f.are_ce_pierde
             then 'Firma n-are nimic de pierdut — nu i s-a facut arhiva si nu i s-a scris.' end,
        case when f.email is null or f.email = ''
             then 'Firma n-are patron cu adresa de e-mail — n-a putut fi avertizata.' end,
        case when f.arhiva_stare is distinct from 'gata'
             then 'Arhiva nu e gata (' || coalesce(f.arhiva_stare, 'nu exista') || ').' end,
        case when not f.spus_83 then 'Avertismentul de la ziua 83 n-a plecat.' end,
        case when not f.spus_89 then 'Avertismentul de la ziua 89 n-a plecat.' end
      ], null) as opreliste
    from firme f
  )
  select c.id, c.inactiv_din, c.zile, c.cui, c.company_name, c.user_id, c.email,
         c.arhiva_id,
         jsonb_build_object('parti', coalesce(c.parti, '[]'::jsonb),
                            'marime', coalesce(c.marime, 0),
                            'fisiere', coalesce(c.numar_fisiere, 0)),
         (cardinality(c.opreliste) = 0),
         c.opreliste
  from cu_opreliste c
  order by c.zile desc;
$function$;

comment on function public.cine_se_sterge_azi() is
  'Toate firmele care au implinit 90 de zile fara abonament, cu `poate` si motivele care le opresc. Se intorc SI cele oprite: un raport care ascunde ce n-a mers e mai rau decat unul lung.';

revoke all on function public.cine_se_sterge_azi() from public, anon, authenticated;
grant execute on function public.cine_se_sterge_azi() to service_role;


create or replace function public.conturile_firmei(p_dealership_id uuid)
returns table(user_id uuid, email text, rol text, ramane boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  select p.id, p.email,
         coalesce((select ur.role::text from public.user_roles ur
                    where ur.user_id = p.id order by ur.role limit 1), 'fara rol'),
         /* Patronul RAMANE. Owner, 12 aug 2026: „aici nu are ce sa se stearga,
            ramane contul normal ca lead." Agentii nu au cont propriu dincolo de
            firma — contul lor a fost facut de patron, pentru firma asta. */
         exists (select 1 from public.user_roles ur
                  where ur.user_id = p.id and ur.role in ('owner', 'saas_admin'))
  from public.profiles p
  where p.dealership_id = p_dealership_id
  order by 4 desc, 2;
$function$;

comment on function public.conturile_firmei(uuid) is
  'Conturile de autentificare ale firmei si care dintre ele ramane dupa stergere. Patronul ramane (devine lead); agentii se sterg.';

revoke all on function public.conturile_firmei(uuid) from public, anon, authenticated;
grant execute on function public.conturile_firmei(uuid) to service_role;
