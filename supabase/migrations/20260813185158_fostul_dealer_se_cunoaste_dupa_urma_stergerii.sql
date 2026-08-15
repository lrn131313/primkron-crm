-- Fostul dealer se cunoaşte după urma ştergerii, nu după lipsa fişei.
--
-- ## Greşeala pe care o repar (a mea, de acum o oră)
--
-- `admin_leaduri_fara_plata` deosebea cele două feluri de lead aşa:
--
--     case when p.id is null then 'nou' else 'fost dealer' end
--
-- Adică: „n-are fişă ⇒ nu s-a înscris complet". Merge azi, fiindcă fişa se naşte
-- abia la plată. Dar ownerul a cerut ca fişa să se facă la ÎNSCRIERE, cu datele
-- omului — CUI şi firmă incluse, fiindcă alea sunt ale LUI, nu ale firmei:
--
--   „Dacă tu la înregistrare completezi datele tale de user + CUI şi firma […]
--    de ce să ţi se şteargă şi CUI-ul şi firma pe care le-ai completat ca parte
--    a procesului de înregistrare ca user?"
--
-- Din clipa aia, ORICINE se înscrie are fişă ⇒ toată lumea ar fi etichetată
-- „fost dealer". Un om care tocmai s-a înscris ar fi sunat ca un client pierdut.
--
-- ## Semnul adevărat
--
-- „A fost dealer" înseamnă un singur lucru: **i s-a şters o firmă**. Iar asta o
-- ştim din `stergeri_firme`, urma pe care ştergerea de la 90 de zile o lasă
-- anume, ţinută 60 de luni. Nu se deduce din ce lipseşte — se citeşte din ce
-- există.
--
-- Comparaţie: nu ghiceşti că cineva a lucrat aici după faptul că n-are legitimaţie.
-- Te uiţi în registrul de plecări.
--
-- Coloana `dealer_pana_la` o citea deja. Acum `fel` se ia din ea, nu din altă
-- parte — o singură sursă pentru două rubrici care spun acelaşi lucru.
--
-- ## Probat
--
--   ✅ patron şters → 'fost dealer', şi cu fişă, şi fără
--   ✅ om cu fişă dar fără urmă de ştergere → 'nou'

drop function if exists public.admin_leaduri_fara_plata();

create or replace function public.admin_leaduri_fara_plata()
returns table (
  user_id         uuid,
  email           text,
  fel             text,
  inregistrat_la  timestamptz,
  email_confirmat boolean,
  prenume         text,
  nume            text,
  telefon         text,
  firma           text,
  cui             text,
  plan_ales       text,
  ultima_vizita   timestamptz,
  dealer_pana_la  timestamptz
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $$
  select u.id,
         u.email::text,
         case when s.stersa_la is not null then 'fost dealer' else 'nou' end,
         u.created_at,
         u.email_confirmed_at is not null,
         coalesce(nullif(trim(p.first_name), ''),
                  nullif(trim(u.raw_user_meta_data ->> 'first_name'), '')),
         coalesce(nullif(trim(p.last_name), ''),
                  nullif(trim(u.raw_user_meta_data ->> 'last_name'), '')),
         coalesce(nullif(trim(p.phone), ''),
                  nullif(trim(u.raw_user_meta_data ->> 'phone'), '')),
         coalesce(nullif(trim(p.denumire_firma), ''),
                  nullif(trim(u.raw_user_meta_data ->> 'company_name'), '')),
         coalesce(nullif(trim(p.cui_firma), ''),
                  nullif(trim(u.raw_user_meta_data ->> 'cui'), '')),
         nullif(trim(u.raw_user_meta_data ->> 'plan'), ''),
         u.last_sign_in_at,
         s.stersa_la
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join lateral (
      select max(sf.stersa_la) as stersa_la
        from public.stergeri_firme sf
       where sf.owner_user_id = u.id and sf.izbutit and not sf.in_gol
    ) s on true
   where p.dealership_id is null
     and not exists (select 1 from public.user_roles ur
                      where ur.user_id = u.id
                        and ur.role in ('saas_admin'::app_role, 'agent'::app_role))
     and u.deleted_at is null
     and (u.raw_user_meta_data ->> 'invited') is distinct from 'true'
     and coalesce(u.is_anonymous, false) = false
     and public.has_role(auth.uid(), 'saas_admin'::app_role)
   order by u.created_at desc;
$$;

comment on function public.admin_leaduri_fara_plata() is
  'Lead = cont de logare fără firmă. „Fost dealer" se citeşte din urma ştergerii (`stergeri_firme`), nu din lipsa fişei — fişa se face la înscriere. Identitatea vine din copia de pe fişă, iar dacă lipseşte, din însemnările de la înscriere.';

revoke all on function public.admin_leaduri_fara_plata() from public;
revoke all on function public.admin_leaduri_fara_plata() from anon;
