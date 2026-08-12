-- Nu-i scriem omului „datele tale se sterg" daca nu are date.
--
-- Owner: „We should only give real information, the system should know when,
-- and to who and what to tell."
--
-- 🟥 Masurat pe 12 aug 2026: cele DOUA firme care numara azi spre stergere sunt
-- cochilii — nume „Companie noua", CUI fals `TEMP_…`, zero masini, zero
-- clienti, n-au platit niciodata. Una are o adresa de Gmail reala. Le-am fi
-- scris unui om „cele 0 masini si 0 clienti ai tai se sterg in 18 zile".
--
-- Ce inseamna „are ceva de pierdut": orice rand din `public` legat de firma,
-- citit din CATALOG, in afara schelariei pe care o primeste ORICE firma doar
-- fiindca exista. Lista de mai jos e MASURATA, nu presupusa: exact mesele care
-- aveau randuri la ambele cochilii, fara ca cineva sa fi lucrat in ele.
--
-- Directia de siguranta conteaza: daca uit sa exclud o masa de schelarie, o
-- cochilie primeste un mesaj inutil (suparator, atat). Daca as uita sa INCLUD o
-- masa cu date reale, am sterge datele cuiva fara sa-l fi avertizat. De aceea
-- se citeste catalogul si se scade schelaria, nu invers.

create or replace function public.firma_are_ceva_de_pierdut(p_dealership_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select exists (
    select 1
    from public.ce_date_are_firma(p_dealership_id) d
    where d.masa not in (
      -- Schelaria: apare la orice firma, fara nicio munca a dealerului.
      -- Masurata pe 12 aug 2026 pe doua firme neatinse de nimeni.
      'admin_invites',              -- invitatia care a facut firma
      'dealership_settings',        -- rand creat la infiintare
      'dealership_spv_credentials', -- rand gol, ca sa nu fie nevoie de upsert
      'document_series',            -- seriile pornesc de la primul dealer
      'notifications',              -- scrise de sistem, nu de om
      'onboarding_progress',        -- creat de declansator
      'profiles',                   -- oamenii, nu datele lor
      'subscriptions',              -- abonamentul insusi
      'team_channels',              -- canalele implicite
      'team_channel_members',
      'emailuri_inactivitate'       -- propria noastra evidenta
    )
  );
$function$;

comment on function public.firma_are_ceva_de_pierdut(uuid) is
  'Are firma vreun rand pus de un OM, dincolo de schelaria pe care o primeste doar fiindca exista? Citeste catalogul si scade o lista MASURATA de mese de infrastructura. Daca e fals, nu-i trimitem mesaje despre pierderea datelor — n-are ce pierde.';

revoke all on function public.firma_are_ceva_de_pierdut(uuid) from public, anon, authenticated;
grant execute on function public.firma_are_ceva_de_pierdut(uuid) to service_role;
