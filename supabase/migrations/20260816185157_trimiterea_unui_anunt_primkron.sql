-- Cum trimite PRIMKRON un anunţ către dealeri.
--
-- Deocamdată se trimite din Claude Code (hotărâre owner, 16 aug 2026); ecranul
-- din panoul de administrare vine mai târziu. Funcţia asta e drumul, ca să nu
-- se scrie INSERT-uri de mână — unde e uşor să uiţi `dealership_id`, să scrii
-- şi adminilor (care nici nu văd clopoţelul), sau să trimiţi unor conturi
-- dezactivate.
--
-- Cui ajunge: fiecare cont ACTIV al fiecărei firme ACTIVE, fără adminii de
-- platformă. O firmă fără abonament e oprită, iar oamenii ei nici nu pot intra
-- în aplicaţie — deci n-ar avea unde citi anunţul.
--
-- ⚠️ `p_link` trece printr-o listă albă în interfaţă
-- (`NotificationItem.tsx`): trebuie să înceapă cu una dintre rutele
-- aplicaţiei (`/masini`, `/setari`, `/alerte`, …). Un link din afară e ignorat
-- tăcut la clic — mai bine îl laşi gol decât să pui unul care nu duce nicăieri.

create or replace function public.trimite_anunt(
  p_titlu         text,
  p_mesaj         text,
  p_link          text default null,
  p_dealership_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cate integer;
begin
  if coalesce(btrim(p_titlu), '') = '' or coalesce(btrim(p_mesaj), '') = '' then
    raise exception 'Anunţul are nevoie şi de titlu, şi de mesaj.';
  end if;

  insert into public.notifications
    (user_id, dealership_id, type, title, message, action_url)
  select
    p.id,
    p.dealership_id,
    'anunt',
    btrim(p_titlu),
    btrim(p_mesaj),
    nullif(btrim(coalesce(p_link, '')), '')
  from public.profiles p
  join public.dealerships d on d.id = p.dealership_id
  where p.is_active is true
    and d.is_active is true
    and (p_dealership_id is null or d.id = p_dealership_id)
    and not exists (
      select 1 from public.user_roles ur
      where ur.user_id = p.id and ur.role = 'saas_admin'
    );

  get diagnostics v_cate = row_count;
  return v_cate;
end;
$$;

comment on function public.trimite_anunt(text, text, text, uuid) is
  'Trimite un anunţ PRIMKRON în clopoţelul dealerilor. Întoarce câţi oameni l-au primit. Doar service_role.';

-- Întreţinere = doar service_role. Santinela închide singură `anon`, dar
-- `authenticated` primeşte EXECUTE din implicitele Supabase — deci se ia
-- explicit, altfel orice agent logat ar putea trimite anunţuri „de la
-- PRIMKRON" tuturor dealerilor din platformă.
revoke all on function public.trimite_anunt(text, text, text, uuid) from authenticated;
