-- Lista meselor de schelarie iese din cod si devine un registru.
--
-- Ce era: `firma_are_ceva_de_pierdut()` avea 11 nume de mese scrise DE MANA in
-- corpul ei. Ca sa adaug a 12-a (evidenta arhivelor) ar fi trebuit sa rescriu
-- functia — adica exact tiparul care ne-a scapat printre degete de sapte ori
-- intr-o saptamana: o lista scrisa de mana, ascunsa in cod, pe care n-o vede
-- niciun `tsc` si niciun test.
--
-- Comparatie: pana acum lista de invitati era scrisa cu creionul pe usa. Acum e
-- un caiet la intrare — se poate citi, se poate verifica, si se vede cine si
-- cand a adaugat pe cineva.
--
-- Ce se schimba: NIMIC in purtare. Aceleasi 11 mese, mutate din cod in rânduri.
-- Probat inainte si dupa pe toate cele 14 firme: acelasi raspuns, firma cu firma.
--
-- Directia de siguranta ramane aceeasi: o masa de schelarie UITATA din registru
-- inseamna un mesaj inutil trimis cuiva care n-are ce pierde. O masa de DATE
-- adaugata din greseala in registru inseamna ca omul isi pierde datele fara sa
-- fie avertizat. De aceea registrul se completeaza cu mana, cu motiv scris, si
-- se verifica: `public.schelaria_e_curata()` spune daca vreo intrare a murit.

create table if not exists public.mese_de_schelarie (
  masa        text primary key,
  de_ce       text not null,
  adaugata_la timestamptz not null default now()
);

comment on table public.mese_de_schelarie is
  'Mesele care capata rânduri fara ca dealerul sa fi muncit nimic (create de declansatoare, de invitatie, de sistem). Se scad cand intrebam „are firma asta ceva de pierdut?". NU sunt mese scutite de stergere — stergerea le ia pe toate.';

comment on column public.mese_de_schelarie.de_ce is
  'De ce e schelarie, in cuvinte. Fara motiv scris, peste un an nimeni nu mai stie daca intrarea e corecta sau o greseala.';

alter table public.mese_de_schelarie enable row level security;
-- Fara politici: se citeste doar din functii SECURITY DEFINER. Un dealer n-are
-- ce cauta in lista noastra de mese.

insert into public.mese_de_schelarie (masa, de_ce) values
  ('admin_invites',              'Invitatia care a facut firma.'),
  ('dealership_settings',        'Rand creat automat la infiintare.'),
  ('dealership_spv_credentials', 'Rand gol, ca sa nu fie nevoie de upsert la prima conectare ANAF.'),
  ('document_series',            'Seriile de documente pornesc odata cu primul dealer.'),
  ('notifications',              'Scrise de sistem, nu de om.'),
  ('onboarding_progress',        'Creat de un declansator, la infiintare.'),
  ('profiles',                   'Oamenii firmei, nu datele lor de lucru.'),
  ('subscriptions',              'Abonamentul insusi — motivul numaratorii, nu o dovada de munca.'),
  ('team_channels',              'Canalele implicite de discutii.'),
  ('team_channel_members',       'Apartenenta la canalele implicite.'),
  ('emailuri_inactivitate',      'Propria noastra evidenta a mesajelor trimise.')
on conflict (masa) do nothing;


create or replace function public.firma_are_ceva_de_pierdut(p_dealership_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.ce_date_are_firma(p_dealership_id) d
    where d.masa not in (select s.masa from public.mese_de_schelarie s)
  );
$function$;

comment on function public.firma_are_ceva_de_pierdut(uuid) is
  'Are firma asta ceva ce s-ar pierde daca i-am sterge datele? Se scade schelaria din `mese_de_schelarie`. Folosita ca sa nu scriem cuiva despre date pe care nu le are.';

revoke all on function public.firma_are_ceva_de_pierdut(uuid) from public, anon, authenticated;
grant execute on function public.firma_are_ceva_de_pierdut(uuid) to service_role;


-- Garda: o intrare din registru care nu mai are corespondent in baza.
-- Se intampla cand o masa e redenumita sau stearsa si nimeni nu se uita inapoi.
create or replace function public.schelaria_e_curata()
returns table(masa text, ce_e_in_neregula text)
language sql
stable
security definer
set search_path to ''
as $function$
  select s.masa,
         case
           when c.oid is null then 'Masa nu mai exista in „public".'
           else 'Masa nu mai are coloana „dealership_id" — nu poate aparea in enumerare.'
         end
  from public.mese_de_schelarie s
  left join pg_catalog.pg_class c
         on c.relname = s.masa
        and c.relkind = 'r'
        and c.relnamespace = 'public'::regnamespace
  where c.oid is null
     or not exists (
       select 1 from pg_catalog.pg_attribute a
       where a.attrelid = c.oid and a.attname = 'dealership_id'
         and a.attnum > 0 and not a.attisdropped
     )
  order by s.masa;
$function$;

comment on function public.schelaria_e_curata() is
  'Intrari moarte din `mese_de_schelarie` (masa stearsa/redenumita, ori fara `dealership_id`). Zero rânduri = registrul e curat.';

revoke all on function public.schelaria_e_curata() from public, anon, authenticated;
grant execute on function public.schelaria_e_curata() to service_role;
