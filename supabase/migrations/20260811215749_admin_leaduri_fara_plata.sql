-- ═══════════════════════════════════════════════════════════════════════════
-- „Înregistraţi fără plată" — lead-urile de marketing
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Owner, 11 aug 2026: „măcar să avem o intrare şi să o folosim în viitor
-- pentru marketing."
--
-- ## Ce se vede
--
-- Cineva îşi face cont pe primkron.ro, completează CUI-ul şi denumirea firmei
-- (obligatorii la înregistrare), apoi se opreşte în pagina de plată. Până
-- acum, omul ăsta dispărea: nu apare nicăieri în admin, fiindcă în CRM se
-- naşte ceva DOAR după o plată reuşită.
--
-- Datele lui există totuşi — stau pe contul de autentificare, în fişa
-- utilizatorului, exact aşa cum le-a scris. Ecranul ăsta doar le scoate la
-- lumină.
--
-- ## Cum se recunoaşte un lead
--
-- „N-are rând în `profiles`". Fişa din CRM se scrie de `provision_self_serve_dealership`,
-- care se cheamă doar la plată reuşită. Deci: cont de autentificare fără fişă
-- în CRM = s-a înregistrat, n-a plătit.
--
-- Se scot din listă cei INVITAŢI de un dealer (angajaţi care încă nu şi-au
-- pus parola): ăia nu sunt lead-uri de marketing, sunt oamenii altcuiva.
--
-- ## De ce printr-o funcţie şi nu direct din aplicaţie
--
-- `auth.users` nu e expus prin PostgREST, dinadins — acolo stau adresele de
-- e-mail ale tuturor. Funcţia citeşte cu drepturile proprietarului
-- (`security definer`), deci paza trebuie să fie ÎN ea: filtrul de rol e în
-- `where`, ca la `admin_facturile_abonamentelor`. Pentru cine nu e staff
-- Primkron, lista iese GOALĂ — nu „acces interzis", ci pur şi simplu nimic.
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function public.admin_leaduri_fara_plata()
returns table (
  user_id         uuid,
  email           text,
  inregistrat_la  timestamptz,
  email_confirmat boolean,
  prenume         text,
  nume            text,
  telefon         text,
  firma           text,
  cui             text,
  plan_ales       text,
  ultima_vizita   timestamptz
)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $$
  select u.id,
         u.email::text,
         u.created_at,
         u.email_confirmed_at is not null,
         nullif(trim(u.raw_user_meta_data ->> 'first_name'), ''),
         nullif(trim(u.raw_user_meta_data ->> 'last_name'), ''),
         nullif(trim(u.raw_user_meta_data ->> 'phone'), ''),
         nullif(trim(u.raw_user_meta_data ->> 'company_name'), ''),
         nullif(trim(u.raw_user_meta_data ->> 'cui'), ''),
         nullif(trim(u.raw_user_meta_data ->> 'plan'), ''),
         u.last_sign_in_at
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.id is null
     and u.deleted_at is null
     -- Angajaţii invitaţi de un dealer nu sunt lead-uri de marketing.
     and (u.raw_user_meta_data ->> 'invited') is distinct from 'true'
     and coalesce(u.is_anonymous, false) = false
     -- 🔒 Paza. Fără ea, orice cont logat ar citi e-mailurile tuturor.
     and public.has_role(auth.uid(), 'saas_admin'::app_role)
   order by u.created_at desc;
$$;

comment on function public.admin_leaduri_fara_plata() is
  'Conturile înregistrate care n-au plătit niciodată (fără rând în profiles) — lead-uri de marketing, cu CUI şi denumirea firmei scrise la înregistrare. Goală pentru oricine nu e saas_admin: filtrul de rol e în WHERE.';
