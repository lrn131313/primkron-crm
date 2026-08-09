-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Self-serve provisioning: called ONLY with the service role key (site
-- /inregistrare/activ + Stripe webhook on primkron.ro). Mirrors
-- accept_dealership_invitation's create-on-accept branch. Idempotent:
-- existing tenant (self-serve retry OR invited user) -> returns it.
create or replace function public.provision_self_serve_dealership(
  p_user_id uuid,
  p_email text,
  p_plan text,
  p_company_name text default null
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_existing uuid;
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_trial_days constant integer := 15;
begin
  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;
  if p_email is null or p_email = '' then
    raise exception 'p_email obligatoriu';
  end if;

  -- Idempotent: tenant already provisioned.
  select dealership_id into v_existing from public.profiles where id = p_user_id;
  if v_existing is not null then
    return v_existing;
  end if;

  -- site plan keys (silver|gold|platinum) -> subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else 'premium'  -- default = gold, matches the site signup default
  end;

  insert into public.dealerships (company_name, email, cui, is_active, subscription_status, subscription_plan)
  values (coalesce(nullif(p_company_name, ''), 'Companie nouă'), lower(p_email), 'TEMP_' || p_user_id::text, true, 'trial', v_plan_code)
  returning id into v_dealership_id;

  insert into public.profiles (id, dealership_id, email, full_name)
  values (p_user_id, v_dealership_id, lower(p_email), '')
  on conflict (id) do update set dealership_id = excluded.dealership_id, email = excluded.email;

  -- user_roles is GLOBAL (user_id, role), no unique index -> explicit guard.
  if not exists (select 1 from public.user_roles where user_id = p_user_id and role = 'owner') then
    insert into public.user_roles (user_id, role) values (p_user_id, 'owner');
  end if;

  insert into public.onboarding_progress (dealership_id)
  values (v_dealership_id) on conflict do nothing;

  select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  if v_plan_id is not null then
    insert into public.subscriptions (dealership_id, plan_id, status, current_period_start, current_period_end, trial_ends_at)
    values (v_dealership_id, v_plan_id, 'trial', now(), now() + (v_trial_days || ' days')::interval, now() + (v_trial_days || ' days')::interval);
  end if;

  return v_dealership_id;
end;
$$;

-- service_role ONLY: anon inherits PUBLIC, authenticated must NOT self-provision
-- (billing truth lives in Stripe; the site backend is the sole caller).
revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from public;
revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from anon;
revoke all on function public.provision_self_serve_dealership(uuid, text, text, text) from authenticated;
grant execute on function public.provision_self_serve_dealership(uuid, text, text, text) to service_role;;
