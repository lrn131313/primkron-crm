-- Vederea răspunde la „există credenţiale?", nu „care sunt". După mutarea
-- secretelor, ea trebuie să citească din `dealership_spv_credentials` — o tabelă
-- pe care apelantul NU are voie s-o citească. Deci nu mai poate fi
-- `security_invoker`: rulează cu drepturile proprietarului vederii.
--
-- Asta mută toată răspunderea pe filtrul de mai jos, aşa că el e SINGURA gardă
-- de tenant şi trebuie să fie fail-closed. Este: pentru un apelant fără sesiune,
-- `auth.uid()` e NULL, `get_user_dealership_id(NULL)` e NULL, iar
-- `dealership_id = NULL` se evaluează la NULL — rândul e exclus. (Un `<>` ar fi
-- fost fail-OPEN aici; `=` nu e.)
--
-- Nu se dă `dealership_id` ca parametru tocmai ca să nu existe nicio cale de a
-- întreba despre alt dealer.

drop view if exists public.spv_connection_status;

create view public.spv_connection_status as
select
  s.dealership_id,
  (c.spv_token is not null)          as are_token,
  s.spv_token_saved_at,
  s.spv_token_expires_at,
  s.spv_test_mode,
  (s.anaf_client_id is not null)     as are_client_id,
  (c.anaf_client_secret is not null) as are_client_secret,
  (c.anaf_refresh_token is not null) as are_refresh_token,
  s.anaf_token_type
from public.dealership_settings s
left join public.dealership_spv_credentials c on c.dealership_id = s.dealership_id
where s.dealership_id = public.get_user_dealership_id((select auth.uid()));

comment on view public.spv_connection_status is
  'Starea conexiunii ANAF SPV fără secrete: doar „există sau nu". Filtrează intern pe dealership-ul apelantului — nu primeşte parametru, deci nu se poate întreba despre alt dealer.';

revoke all on public.spv_connection_status from public, anon;
grant select on public.spv_connection_status to authenticated;
