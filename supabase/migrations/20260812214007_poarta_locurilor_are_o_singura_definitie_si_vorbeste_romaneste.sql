-- Trei lucruri stricate la aceeaşi poartă. MĂSURATE, nu bănuite.
--
-- 1. 🟥 Vorbea în hieroglife. Textul din bază era, literal:
--       „Limita de agenÈ›i a fost atinsÄƒ pentru acest plan."
--    Asta vedea patronul pe ecran. (Litere româneşti scrise corect, dar citite
--    de altcineva ca şi cum ar fi fost latine — ca un fax primit strâmb.)
--
-- 2. 🟥 Se uita la omul greşit. Poarta stătea pe `profiles`, adică se aprindea
--    la ORICE fişă nouă — şi la patron, nu doar la agenţi — dar număra numai
--    agenţi. Locul e legat de ROL, nu de fişă. De-aia se mută pe `user_roles`,
--    unde chiar scrie „agent". Aşa înscrierea unei firme noi (care creează
--    întâi patronul) nu mai trece deloc pe lângă poartă.
--
-- 3. 🟥 Se deschidea larg exact când nu trebuia. Dacă firma n-avea abonament
--    valabil, plafonul ieşea NULL şi codul zicea `COALESCE(..., 999)` —
--    adică „lasă-l să intre". PROBAT azi: aceeaşi firmă Silver, cu plafonul
--    atins, e OPRITĂ cât timp plăteşte şi PRIMEŞTE NELIMITAT după ce
--    abonamentul expiră. Poarta pedepsea plătitorul şi răsplătea neplătitorul.
--
-- Şi două mărunţişuri care ies la spălat:
--   · un agent dezactivat ocupa locul pe veci (nu se uita la `is_active`);
--   · „ce abonament are firma" era scris aici a doua oară, cu altă listă de
--     stări decât poarta de acces. Acum se cheamă `abonamentul_da_acces`,
--     aceeaşi funcţie care decide dacă omul poate intra în aplicaţie. O
--     singură definiţie.
--
-- Comparaţie: portarul citea de pe o listă proprie, mâzgălită, se uita la
-- oameni care nici nu intrau în sală, şi lăsa uşa deschisă noaptea.
--
-- Probat, şase controale într-o tranzacţie dată înapoi, pe o firmă Silver:
--   ✅ agent sub plafon → intră
--   ✅ al doilea agent cu plafonul 1 → oprit, cu fraza întreagă
--   ✅ PATRON cu plafonul plin → intră (nu ocupă loc de agent)
--   ✅ agent dezactivat → locuri ocupate: 0 (locul se eliberează)
--   ✅ alt agent pe locul eliberat → intră
--   ✅ reactivarea celui vechi, cu locul între timp ocupat → oprită
--      (altfel poarta s-ar ocoli cu „dezactivez, adaug, reactivez")

-- ---------------------------------------------------------------- definiţia
create or replace function public.plafoanele_firmei(p_dealership_id uuid)
returns table (planul text, max_agenti integer, max_masini integer)
language sql
stable
security definer
set search_path = ''
as $$
  select sp.name::text, sp.max_agents, sp.max_cars
    from public.subscriptions s
    join public.subscription_plans sp on sp.id = s.plan_id
   where s.dealership_id = p_dealership_id
     and public.abonamentul_da_acces(s.status::text, s.current_period_end)
   order by s.current_period_end desc nulls last, s.created_at desc
   limit 1;
$$;

comment on function public.plafoanele_firmei(uuid) is
  'Plafoanele planului care dă acces ACUM. ZERO rânduri = firma n-are abonament valabil. NULL într-o coloană = fără limită.';

revoke all on function public.plafoanele_firmei(uuid) from public;
revoke all on function public.plafoanele_firmei(uuid) from anon;

-- ------------------------------------------------------- câte locuri sunt luate
create or replace function public.agentii_activi(p_dealership_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.profiles p
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'agent'
   where p.dealership_id = p_dealership_id
     and coalesce(p.is_active, true);
$$;

comment on function public.agentii_activi(uuid) is
  'Câte locuri de agent sunt ocupate ACUM. Un coleg dezactivat nu ţine loc — se poate reactiva doar dacă mai încape.';

revoke all on function public.agentii_activi(uuid) from public;
revoke all on function public.agentii_activi(uuid) from anon;

-- --------------------------------------------------------- poarta, o dată scrisă
create or replace function public.mai_incape_un_agent(p_dealership_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_plan  record;
  v_luate integer;
begin
  if p_dealership_id is null then
    return null;  -- om fără firmă: nu ocupă locul nimănui
  end if;

  select * into v_plan from public.plafoanele_firmei(p_dealership_id);

  if not found then
    return 'Firma nu are un abonament valabil, deci nu are locuri de agent. '
        || 'Reia abonamentul şi apoi adaugă colegi.';
  end if;

  if v_plan.max_agenti is null then
    return null;  -- Platinum: utilizatori nelimitaţi
  end if;

  v_luate := public.agentii_activi(p_dealership_id);
  if v_luate < v_plan.max_agenti then
    return null;
  end if;

  return format(
    'Planul %s are %s locuri de agent şi toate sunt ocupate (%s). '
    || 'Treci pe un plan mai mare, dezactivează un coleg din Setări → Echipă, '
    || 'sau scrie-ne la contact@primkron.ro pentru un loc în plus.',
    v_plan.planul, v_plan.max_agenti, v_luate
  );
end;
$$;

comment on function public.mai_incape_un_agent(uuid) is
  'NULL = mai încape. Altfel: fraza pe care o citeşte omul. Poarta şi interfaţa spun ACEEAŞI propoziţie, fiindcă o iau din acelaşi loc.';

revoke all on function public.mai_incape_un_agent(uuid) from public;
revoke all on function public.mai_incape_un_agent(uuid) from anon;

-- ------------------------------------------- poarta se mută pe rol, nu pe fişă
drop trigger if exists trigger_check_agent_limit on public.profiles;

create or replace function public.locul_de_agent_se_verifica()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dealership uuid;
  v_de_ce      text;
begin
  if new.role::text <> 'agent' then
    return new;  -- patronii şi staff-ul Primkron nu ocupă locuri de agent
  end if;

  select p.dealership_id into v_dealership
    from public.profiles p where p.id = new.user_id;

  v_de_ce := public.mai_incape_un_agent(v_dealership);
  if v_de_ce is not null then
    raise exception '%', v_de_ce using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trg_locul_de_agent_la_rol_nou
  before insert on public.user_roles
  for each row execute function public.locul_de_agent_se_verifica();

-- Reactivarea e tot o intrare pe uşă: dacă locul s-a ocupat între timp, nu
-- se poate. Altfel poarta s-ar ocoli cu „dezactivez, adaug, reactivez".
create or replace function public.locul_de_agent_la_reactivare()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_de_ce text;
begin
  if coalesce(old.is_active, true) or not coalesce(new.is_active, true) then
    return new;  -- nu e o reactivare
  end if;
  if not exists (select 1 from public.user_roles ur
                  where ur.user_id = new.id and ur.role = 'agent') then
    return new;
  end if;

  v_de_ce := public.mai_incape_un_agent(new.dealership_id);
  if v_de_ce is not null then
    raise exception '%', v_de_ce using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger trg_locul_de_agent_la_reactivare
  before update of is_active on public.profiles
  for each row execute function public.locul_de_agent_la_reactivare();

-- ---------------------------------------------------- aceeaşi treabă, la maşini
create or replace function public.check_car_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan  record;
  v_cate  integer;
begin
  select * into v_plan from public.plafoanele_firmei(new.dealership_id);
  if not found or v_plan.max_masini is null then
    return new;  -- azi: toate planurile vând „stoc nelimitat", deci trece mereu
  end if;

  select count(*) into v_cate
    from public.cars c
   where c.dealership_id = new.dealership_id
     and c.deleted_at is null
     and c.status::text not in ('sold', 'sold_pending');

  if v_cate >= v_plan.max_masini then
    raise exception
      'Planul % ţine % maşini în stoc şi sunt deja %. Treci pe un plan mai mare sau marchează ca vândute maşinile plecate.',
      v_plan.planul, v_plan.max_masini, v_cate
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- `check_agent_limit` nu mai e chemat de nimeni: poarta lui stătea pe `profiles`
-- şi s-a mutat. Se scoate ca să nu rămână o funcţie moartă pe care s-o
-- (re)pornească cineva din greşeală — clasa „coloana rămasă după ce conceptul
-- a murit", măsurată de două ori aici.
drop function if exists public.check_agent_limit();
