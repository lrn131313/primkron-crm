-- „Planul Silver are 1 locuri de agent" — aşa suna mesajul.
--
-- Mărunt, dar e prima propoziţie pe care o citeşte patronul când e oprit la
-- uşă. Un text care nu ştie româneşte face să pară că nici regula nu e
-- serioasă. Româna cere: 1 loc · 2–19 locuri · 20 DE locuri.
--
-- Probat: plafon 1 → „are 1 loc de agent şi e ocupat"; plafon 5, cu un singur
-- loc luat → NULL (mai încape).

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
  v_cate  text;
  v_stare text;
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

  -- 1 loc · 2–19 locuri · 20 de locuri
  v_cate := case
              when v_plan.max_agenti = 1 then '1 loc'
              when v_plan.max_agenti < 20 then v_plan.max_agenti || ' locuri'
              else v_plan.max_agenti || ' de locuri'
            end;
  v_stare := case when v_plan.max_agenti = 1
                  then 'şi e ocupat'
                  else format('şi toate sunt ocupate (%s)', v_luate)
             end;

  return format(
    'Planul %s are %s de agent %s. '
    || 'Treci pe un plan mai mare, dezactivează un coleg din Setări → Echipă, '
    || 'sau scrie-ne la contact@primkron.ro pentru un loc în plus.',
    v_plan.planul, v_cate, v_stare
  );
end;
$$;

revoke all on function public.mai_incape_un_agent(uuid) from public;
revoke all on function public.mai_incape_un_agent(uuid) from anon;
