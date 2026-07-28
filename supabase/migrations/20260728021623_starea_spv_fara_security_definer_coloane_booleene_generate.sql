-- Advisorii au ridicat un ERROR pe vederea `spv_connection_status`:
-- „security_definer_view". Aveau dreptate să-l ridice, iar eu greşisem raportând
-- „0 ERROR" înainte de a o reface ca definer.
--
-- O făcusem definer dintr-un motiv real: ca să răspundă la „există token?" avea
-- nevoie să citească `spv_token`, exact coloana pe care apelantul NU are voie
-- s-o citească. Dar asta muta toată izolarea între firme pe un `where` scris de
-- mână în corpul vederii — un singur `<>` în loc de `=` şi devenea fail-open.
--
-- Soluţia curată: nu vederea calculează booleanul, ci BAZA. Trei coloane
-- generate, permanent egale cu „coloana secretă e completată", pe care le putem
-- da la citire fără să dăm secretul. Aşa vederea redevine `security_invoker`,
-- iar izolarea o face RLS-ul — mecanismul potrivit — nu un predicat copiat.
--
-- Verificat înainte de a schimba comportamentul: singurul consumator al vederii
-- e `useSpvSettings`, folosit doar în `/setari/integrari`, marcat `ownerOnly` în
-- `SettingsSidebar`. Politica de SELECT pe credenţiale e tot owner-scoped, deci
-- pentru orice utilizator real răspunsul rămâne identic.

alter table public.dealership_spv_credentials
  add column are_token boolean
    generated always as (spv_token is not null) stored,
  add column are_client_secret boolean
    generated always as (anaf_client_secret is not null) stored,
  add column are_refresh_token boolean
    generated always as (anaf_refresh_token is not null) stored;

comment on column public.dealership_spv_credentials.are_token is
  'Doar „există sau nu". Singura coloană derivată din secret pe care aplicaţia are voie s-o citească — vezi grantul de mai jos.';

grant select (dealership_id, are_token, are_client_secret, are_refresh_token)
  on public.dealership_spv_credentials to authenticated;

-- Vederea, acum fără drepturi împrumutate. `join` simplu, nu `left join`:
-- cine nu are voie să vadă rândul de credenţiale primeşte ZERO rânduri
-- („nu ştiu"), nu un rând cu NULL-uri care s-ar citi ca „neconectat".
-- `useSpvSettings` tratează deja lipsa rândului (PGRST116 → null).
drop view if exists public.spv_connection_status;

create view public.spv_connection_status
with (security_invoker = on) as
select
  s.dealership_id,
  c.are_token,
  s.spv_token_saved_at,
  s.spv_token_expires_at,
  s.spv_test_mode,
  (s.anaf_client_id is not null) as are_client_id,
  c.are_client_secret,
  c.are_refresh_token,
  s.anaf_token_type
from public.dealership_settings s
join public.dealership_spv_credentials c on c.dealership_id = s.dealership_id;

comment on view public.spv_connection_status is
  'Starea conexiunii ANAF SPV fără secrete: doar „există sau nu". Rulează cu drepturile apelantului (security_invoker), deci izolarea între firme o fac politicile RLS ale celor două tabele, nu un filtru scris în vedere.';

revoke all on public.spv_connection_status from public, anon;
grant select on public.spv_connection_status to authenticated;

-- Funcţia-trigger adăugată de mine a scăpat de măturarea din
-- `20260516120500_advisors_sec_revoke_trigger_fn_execute_from_public`: Postgres
-- dă EXECUTE lui PUBLIC automat, iar anon/authenticated moştenesc de acolo, deci
-- era apelabilă prin /rest/v1/rpc/. Aceeaşi convenţie, acelaşi motiv: o funcţie
-- de trigger nu se cheamă niciodată direct, iar trigger-ul rulează cu drepturile
-- proprietarului, nu ale apelantului — deci revocarea nu strică nimic.
revoke execute on function public._creeaza_randul_de_credentiale_spv()
  from public, anon, authenticated;

NOTIFY pgrst, 'reload schema';
