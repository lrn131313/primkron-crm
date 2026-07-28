-- Secretele ANAF stăteau în `dealership_settings`, o tabelă pe care ORICE membru
-- al dealerului o poate citi (politica „Users see own dealership settings";
-- UPDATE/DELETE sunt owner-only, citirea nu). Dovedit prin impersonare: un agent
-- non-owner a citit `anaf_client_secret` şi `spv_token`.
--
-- De ce tabelă separată şi nu revocare pe coloane: `useDealershipSettings` face
-- `select('*')`, iar Postgres respinge ATÂT interogarea, cât şi ecranul — măsurat:
-- „permission denied for table dealership_settings". Iar o listă de 19 coloane
-- permise ar fi trebuit ţinută sincronizată la fiecare coloană nouă.
--
-- Aici, drepturile spun exact ce vrem: aplicaţia SCRIE, dar nu poate CITI.
-- `service_role` (funcţiile edge) citeşte, fiindcă ocoleşte RLS şi are drepturi
-- proprii. O coloană nouă adăugată vreodată în `dealership_settings` e automat
-- în siguranţă, fiindcă secretele nu mai locuiesc acolo.

create table if not exists public.dealership_spv_credentials (
  dealership_id uuid primary key references public.dealerships(id) on delete cascade,
  spv_token text,
  anaf_client_secret text,
  anaf_refresh_token text,
  updated_at timestamptz not null default now()
);

comment on table public.dealership_spv_credentials is
  'Secretele ANAF SPV. Aplicaţia poate SCRIE (insert/update) dar NU poate CITI — niciun grant de SELECT pe coloanele cu secrete. Citirea se face doar din funcţiile edge, cu service_role.';

-- mutăm datele existente
insert into public.dealership_spv_credentials
  (dealership_id, spv_token, anaf_client_secret, anaf_refresh_token)
select dealership_id, spv_token, anaf_client_secret, anaf_refresh_token
from public.dealership_settings
where spv_token is not null
   or anaf_client_secret is not null
   or anaf_refresh_token is not null
on conflict (dealership_id) do nothing;

alter table public.dealership_spv_credentials enable row level security;

-- Fără politică de SELECT: nimeni, niciodată. `service_role` ocoleşte RLS.
create policy "Proprietarul isi creeaza credentialele"
  on public.dealership_spv_credentials for insert to authenticated
  with check (
    dealership_id = public.get_user_dealership_id((select auth.uid()))
    and public.is_dealership_owner((select auth.uid()))
  );

create policy "Proprietarul isi modifica credentialele"
  on public.dealership_spv_credentials for update to authenticated
  using (
    dealership_id = public.get_user_dealership_id((select auth.uid()))
    and public.is_dealership_owner((select auth.uid()))
  )
  with check (
    dealership_id = public.get_user_dealership_id((select auth.uid()))
    and public.is_dealership_owner((select auth.uid()))
  );

-- Drepturile: scriere da, citire nu.
revoke all on public.dealership_spv_credentials from public, anon, authenticated;

-- `dealership_id` are nevoie de SELECT ca să poată fi folosit în WHERE-ul unui
-- UPDATE şi în verificarea de conflict la upsert. Nu e un secret.
grant select (dealership_id) on public.dealership_spv_credentials to authenticated;
grant insert (dealership_id, spv_token, anaf_client_secret, anaf_refresh_token)
  on public.dealership_spv_credentials to authenticated;
grant update (spv_token, anaf_client_secret, anaf_refresh_token, updated_at)
  on public.dealership_spv_credentials to authenticated;
