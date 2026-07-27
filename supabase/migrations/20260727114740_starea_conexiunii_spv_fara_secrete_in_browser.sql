-- Interfaţa are nevoie să ştie DACĂ există o conexiune la SPV, nu care e
-- secretul ei. Până acum `useSpvSettings` cerea coloanele brute:
--
--   select spv_token, ..., anaf_client_id, anaf_client_secret, anaf_refresh_token
--
-- iar rezultatul le folosea EXCLUSIV ca `!!valoare`. Preţul: orice utilizator
-- care deschidea Setări sau pagina Facturi îşi descărca în browser token-ul SPV
-- şi secretul OAuth ale firmei.
--
-- Politica de SELECT pe `dealership_settings` e „Users see own dealership
-- settings" — TOŢI membrii dealerului, nu doar proprietarul (UPDATE şi DELETE
-- sunt limitate la proprietar, citirea nu). Dovedit prin impersonare: un agent
-- non-owner din Test Dealership a citit `anaf_client_secret` şi `spv_token`.
-- Cu un dealer conectat real la ANAF, asta înseamnă că un angajat de vânzări
-- poate depune sau descărca documente fiscale în numele firmei, din afara
-- aplicaţiei şi fără urmă în audit.
--
-- Vederea răspunde la întrebarea „există?" pe server, aşa că secretul nu mai
-- pleacă deloc către client. `security_invoker = on` face ca RLS-ul de pe
-- tabela de bază să se aplice neschimbat: fiecare vede tot doar dealerul lui,
-- fără nicio politică nouă de întreţinut.
--
-- NU închide singură gaura: RLS încă permite unui agent să interogheze direct
-- tabela. Enforcement-ul complet cere revocarea drepturilor pe coloane, iar
-- aceea e blocată până când `useReceivedInvoices` nu mai trece `spv_token`
-- prin browser către funcţia edge.

create or replace view public.spv_connection_status
with (security_invoker = on) as
select
  dealership_id,
  (spv_token is not null)          as are_token,
  spv_token_saved_at,
  spv_token_expires_at,
  spv_test_mode,
  (anaf_client_id is not null)     as are_client_id,
  (anaf_client_secret is not null) as are_client_secret,
  (anaf_refresh_token is not null) as are_refresh_token,
  anaf_token_type
from public.dealership_settings;

comment on view public.spv_connection_status is
  'Starea conexiunii ANAF SPV fără secrete: doar „există sau nu". Interfaţa citeşte de aici, nu din dealership_settings.';

grant select on public.spv_connection_status to authenticated;
revoke all on public.spv_connection_status from public, anon;
