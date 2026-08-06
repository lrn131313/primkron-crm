-- Planul plătit pe site ajunge și în CRM, nu doar la prima cumpărare.
--
-- ## Ce se rupea
--
-- Site-ul de prezentare vinde abonamentul; CRM-ul decide ce module deschide.
-- La PRIMA cumpărare mergea: `provision_self_serve_dealership` crea rândul de
-- abonament cu planul corect. Dar funcția aia iese devreme dacă dealerul
-- există deja („idempotentă"), deci la **orice schimbare ulterioară** —
-- upgrade Silver → Platinum, o plată eșuată, o anulare — CRM-ul nu afla nimic.
--
-- Site-ul scria noutatea doar în `app_metadata` (fișa utilizatorului din
-- sistemul de conturi), iar poarta CRM-ului, `dealership_has_feature`, nu se
-- uită acolo niciodată: ea citește `subscriptions` → `subscription_plans`.
--
-- Pe românește: omul plătea Platinum și rămânea cu modulele de Silver. Sau
-- invers — își oprea plata și păstra tot.
--
-- Măsurat pe 7 aug 2026: 0 dealeri afectați, fiindcă nimeni n-a cumpărat încă
-- prin site. Se repară ACUM, cât nu doare pe nimeni.
--
-- ## Ce face funcția asta
--
-- E singura ușă prin care site-ul poate spune CRM-ului „planul s-a schimbat".
-- Traduce numele planurilor (site: silver/gold/platinum → CRM:
-- basic/premium/enterprise) și stările Stripe în stările CRM-ului.
--
-- 🟥 Nu o poate chema un utilizator obișnuit. Dacă ar putea, oricine cu cont
-- și-ar cere singur Platinum, gratis. Are voie DOAR `service_role` — cheia de
-- server pe care o are site-ul și pe care browserul n-o vede niciodată. Sunt
-- două lacăte pe aceeași ușă: drepturile de execuție și o verificare în corpul
-- funcției, ca să nu depindem de un singur lucru.

create or replace function public.sync_subscription_from_site(
  p_user_id uuid,
  p_plan text default null,
  p_stripe_status text default null,
  p_stripe_customer_id text default null,
  p_stripe_subscription_id text default null,
  p_period_end timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_status text;
  v_existing public.subscriptions%rowtype;
begin
  -- Lacătul dinăuntru. `auth.role()` spune cu ce cheie s-a intrat.
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'sync_subscription_from_site: doar service_role'
      using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'p_user_id obligatoriu';
  end if;

  select dealership_id into v_dealership_id from public.profiles where id = p_user_id;
  if v_dealership_id is null then
    -- Utilizator fără dealer: nu inventăm unul. Provizionarea e treaba
    -- lui `provision_self_serve_dealership`, chemat separat de site.
    return null;
  end if;

  -- site (silver|gold|platinum) -> subscription_plans.code
  v_plan_code := case lower(coalesce(p_plan, ''))
    when 'silver' then 'basic'
    when 'gold' then 'premium'
    when 'platinum' then 'enterprise'
    else null
  end;
  if v_plan_code is not null then
    select id into v_plan_id from public.subscription_plans where code::text = v_plan_code limit 1;
  end if;

  -- stările Stripe -> stările CRM (vezi subscriptions_status_check)
  v_status := case lower(coalesce(p_stripe_status, ''))
    when 'active' then 'active'
    when 'trialing' then 'trial'
    when 'past_due' then 'suspended'
    when 'unpaid' then 'suspended'
    when 'incomplete' then 'suspended'
    when 'paused' then 'suspended'
    when 'canceled' then 'cancelled'
    when 'incomplete_expired' then 'expired'
    else null
  end;

  select * into v_existing
    from public.subscriptions
   where dealership_id = v_dealership_id
   order by created_at desc
   limit 1;

  if v_existing.id is null then
    -- Fără plan cunoscut n-avem ce rând să scriem: `plan_id` e obligatoriu.
    if v_plan_id is null then
      return null;
    end if;
    insert into public.subscriptions (
      dealership_id, plan_id, status, current_period_start, current_period_end,
      stripe_customer_id, stripe_subscription_id, activated_at
    ) values (
      v_dealership_id, v_plan_id, coalesce(v_status, 'active'), now(),
      coalesce(p_period_end, now() + interval '30 days'),
      p_stripe_customer_id, p_stripe_subscription_id,
      case when coalesce(v_status, 'active') = 'active' then now() else null end
    );
    return v_dealership_id;
  end if;

  /* Fiecare câmp se schimbă doar dacă am primit ceva pentru el. Un eveniment
     Stripe care nu spune nimic despre plan nu trebuie să șteargă planul. */
  update public.subscriptions
     set plan_id                = coalesce(v_plan_id, plan_id),
         status                 = coalesce(v_status, status),
         stripe_customer_id     = coalesce(p_stripe_customer_id, stripe_customer_id),
         stripe_subscription_id = coalesce(p_stripe_subscription_id, stripe_subscription_id),
         current_period_end     = coalesce(p_period_end, current_period_end),
         activated_at           = case
                                    when v_status = 'active' and activated_at is null then now()
                                    else activated_at
                                  end,
         cancelled_at           = case
                                    when v_status = 'cancelled' then coalesce(cancelled_at, now())
                                    else cancelled_at
                                  end,
         updated_at             = now()
   where id = v_existing.id;

  return v_dealership_id;
end;
$$;

-- Lacătul din afară. Santinela ia deja dreptul lui PUBLIC și `anon` la orice
-- funcție nouă; aici scoatem în plus `authenticated`, fiindcă un dealer logat
-- NU are ce căuta la butonul care-i schimbă planul.
revoke all on function public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz) from authenticated;

comment on function public.sync_subscription_from_site(uuid, text, text, text, text, timestamptz) is
  'Puntea site → CRM pentru schimbările de abonament. Doar service_role. Vezi migrarea 20260807014500.';
