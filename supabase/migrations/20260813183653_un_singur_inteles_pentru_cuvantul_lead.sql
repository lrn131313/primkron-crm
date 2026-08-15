-- Un singur înţeles pentru cuvântul „lead".
--
-- ## Ce se vedea
--
-- Ecranul `/administrare/lead-uri` era gol şi scria liniştitor „Toţi cei
-- înregistraţi au un dealership". Măsurat pe 13 aug: 16 conturi, 16 fişe ⇒ zero
-- rânduri. Şi propoziţia era falsă: exista deja o fişă fără firmă.
--
-- ## De ce
--
-- În acelaşi produs trăiau două definiţii care se exclud:
--
--   · lista întreba „cine are cont şi N-ARE fişă?" (`where p.id is null`)
--   · migrarea din 12 aug scria că lead = „cont CU fişă şi FĂRĂ firmă"
--
-- Orice om era lead după una şi nu era lead după cealaltă. Iar ştergerea de la
-- 90 de zile produce exact al doilea fel: patronului i se ia firma şi rolul,
-- dar fişa îi rămâne ⇒ nu mai e dealer, dar nici lead. Cădea între scaune.
--
-- Owner, 13 aug: „Trebuie să avem doar un criteriu de lead — şi la înregistrare,
-- şi fără abonament, şi după expirare şi ştergere date să avem contul patronului
-- + CUI şi firmă." Şi: „acesta nu o să apară ca dealership până când nu are o
-- subscripţie."
--
-- ## Criteriul, scris o dată
--
--     LEAD = cont de logare care NU are firmă.
--
-- Atât. „Fără firmă" acoperă amândouă felurile, fiindcă amândouă înseamnă
-- acelaşi lucru pentru vânzări: un om cu care putem vorbi, care nu ne plăteşte.
--
--   · **nou** — s-a înscris pe site şi n-a ajuns la plată. N-are fişă deloc.
--     Identitatea lui stă în însemnările de la înscriere.
--   · **fost dealer** — a plătit, s-a oprit, i s-au şters datele la ziua 90.
--     Are fişă, dezlipită de firmă. Identitatea lui stă pe fişă, pusă acolo
--     de migrarea `20260813182604`.
--
-- Coloana `fel` spune care e care, ca omul de la telefon să ştie dacă sună un
-- necunoscut sau un client pierdut.
--
-- ## Cine NU e lead, şi de unde ştim
--
--   · **noi** — rolul `saas_admin`;
--   · **agenţii** — rolul `agent`. Contează, fiindcă ştergerea de la 90 de zile
--     le ŞTERGE fişa (spre deosebire de patron, care e doar dezlipit) — deci un
--     fost agent arată din afară exact ca un om care nu s-a înscris niciodată.
--     Semnul care îi deosebeşte: rândul din `user_roles` NU se şterge la
--     curăţenie (masa n-are `dealership_id`, deci mătura sare peste ea), iar
--     rolul de patron se şterge anume. Aşadar: fără rol = lead; rol `agent` = om
--     al altcuiva.
--   · conturile şterse, cele anonime, şi cei invitaţi care n-au acceptat încă.
--
-- ## De unde vine identitatea
--
-- `coalesce(copia de pe fişă, însemnările de la înscriere)`. În ordinea asta,
-- fiindcă fişa ţine ce a ieşit din CONFIGURARE (adevărul firmei), iar
-- însemnările ţin ce a scris omul la ÎNSCRIERE (sămânţa). Cine a fost dealer are
-- prima; cine n-a ajuns niciodată acolo are a doua.
--
-- La fel şi numele: fişa întâi, însemnările pe urmă.
--
-- ## Probat
--
--   ✅ patron şters într-o tranzacţie dată înapoi → apare ca `fost dealer`,
--      cu CUI şi denumire
--   🟥 control negativ: un agent cu fişa ştearsă NU apare
--   🟥 control negativ: `saas_admin`-ul fără firmă NU apare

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
         case when p.id is null then 'nou' else 'fost dealer' end,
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
         (select max(s.stersa_la) from public.stergeri_firme s
           where s.owner_user_id = u.id and s.izbutit and not s.in_gol)
    from auth.users u
    left join public.profiles p on p.id = u.id
   where p.dealership_id is null                      -- „fără firmă" acoperă şi fişa care lipseşte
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
  'Lead = cont de logare fără firmă. Acoperă şi pe cel care nu s-a înscris complet („nou"), şi pe fostul dealer căruia i s-au şters datele („fost dealer"). Identitatea vine din copia de pe fişă, iar dacă lipseşte, din însemnările de la înscriere.';

revoke all on function public.admin_leaduri_fara_plata() from public;
revoke all on function public.admin_leaduri_fara_plata() from anon;
