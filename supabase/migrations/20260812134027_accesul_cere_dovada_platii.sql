-- Accesul cere dovada plăţii
-- ============================================================================
--
-- Owner, 12 aug 2026: „daca nu a platit, nu trebuie sa primeasca acces. Garda
-- trebuie sa fie clara: ai platit ai acces pana la urmatorul billing cycle, nu
-- ai platit, nu ai acces."
--
-- ## Ce se întâmpla
--
-- Două uşi se deschideau singure, fără ca vreun leu să intre în cont:
--
-- 1. **Cardul care n-a trecut.** La Stripe, `incomplete` înseamnă „am pornit
--    abonamentul, dar prima plată n-a reuşit" — de obicei clientul a închis
--    fereastra la confirmarea băncii. Noi îl traduceam în `suspended`, care e
--    o stare CU acces. Cu perioada primită de la Stripe (~30 de zile) plus
--    cele 7 zile de graţie ale porţii, ieşeau **37 de zile de CRM pe gratis**.
--
-- 2. **Treaba de noapte.** `expire_trials_to_target_plan` rulează în fiecare
--    noapte la 00:05 (cron `expire-trials-to-target-plan`) şi lua proba
--    expirată, o făcea `active` pentru încă 30 de zile şi îi punea
--    `activated_at = now()` — fără să se uite dacă omul a dat vreodată un
--    card. Practic o probă de 15 zile se prelungea singură cu 30.
--
-- ## Cum se închid
--
-- Un singur principiu, scris o dată: **un abonament nu poate da acces dacă nu
-- putem arăta DE CE.** „De ce" înseamnă unul din trei lucruri:
--   - `activated_at` e completat — au intrat bani;
--   - e o probă anume: `status = 'trial'` ŞI `trial_ends_at` completat;
--   - a deschis-o Primkron (`saas_admin`) — atunci garda scrie ea motivul, ca
--     rândul să nu rămână fără explicaţie.
--
-- Garda stă în BAZĂ, ca un declanşator, nu doar în traducător — altfel ar fi o
-- sugestie pentru cine intră pe uşa din faţă.
--
-- ## Ce NU se schimbă
--
-- Dealerul care A plătit şi căruia i-a picat cardul la reînnoire (`past_due`,
-- `unpaid`) rămâne cu acces în cele 7 zile de graţie. El a plătit ciclul care
-- tocmai s-a încheiat; graţia e răgazul în care banca reîncearcă. A-l da afară
-- în ziua în care i-a expirat cardul ar fi exact invers decât vrem.
--
-- Rândurile vechi rămân neatinse (măsurat: 12 `active`, din care 4 fără
-- `activated_at` — dealeri intraţi prin seed, înainte ca regulile să existe).
-- Garda le opreşte doar dacă cineva ÎNCEARCĂ acum să le deschidă uşa mai
-- departe: schimbare de stare spre acces, sau prelungirea perioadei.

-- ── 1. Traducătorul Stripe → CRM ───────────────────────────────────────────
create or replace function public.sync_subscription_from_site(
  p_user_id uuid,
  p_plan text default null,
  p_stripe_status text default null,
  p_stripe_customer_id text default null,
  p_stripe_subscription_id text default null,
  p_period_end timestamp with time zone default null,
  p_billing_snapshot jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_dealership_id uuid;
  v_plan_code text;
  v_plan_id uuid;
  v_status text;
  v_status_initial text;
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
    -- A plătit ciclul trecut, cardul a picat la reînnoire: graţia îl ţine.
    when 'past_due' then 'suspended'
    when 'unpaid' then 'suspended'
    when 'paused' then 'suspended'
    -- 🟥 Prima plată n-a reuşit NICIODATĂ. Până azi ajungea `suspended`, adică
    -- 37 de zile de acces gratuit. Nu e „suspendat", e „n-a început".
    when 'incomplete' then 'expired'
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

    /* Primul rând al firmei. Dacă starea NU e una în care ştim că s-a plătit
       (`active`) sau că e o probă anume (`trial`), nu deschidem uşa: un
       abonament care se naşte direct „suspendat" sau „anulat" înseamnă că
       n-am văzut niciodată o plată reuşită.

       Se rezolvă aici, nu prin gardă: dacă am lăsa garda să arunce, RPC-ul ar
       da eroare, webhook-ul i-ar răspunde lui Stripe cu 500, iar Stripe ar
       reîncerca trei zile la rând o plată care nu are cum să reuşească. */
    v_status_initial := case
      when coalesce(v_status, 'active') in ('active', 'trial') then coalesce(v_status, 'active')
      else 'expired'
    end;

    insert into public.subscriptions (
      dealership_id, plan_id, status, current_period_start, current_period_end,
      trial_ends_at, stripe_customer_id, stripe_subscription_id, activated_at,
      billing_snapshot, billing_snapshot_at
    ) values (
      v_dealership_id, v_plan_id, v_status_initial, now(),
      /* 🟥 Aici scria `now() + interval '30 days'`. Adică: dacă Stripe nu ne-a
         spus până când e plătit, ne inventam noi o lună. Nu ghicim — fără
         termen primit, perioada se încheie ACUM şi omul vede „expirat". */
      coalesce(p_period_end, now()),
      -- O probă trebuie să spună când se termină, altfel nu e o probă.
      case when v_status_initial = 'trial' then coalesce(p_period_end, now()) else null end,
      p_stripe_customer_id, p_stripe_subscription_id,
      case when v_status_initial = 'active' then now() else null end,
      p_billing_snapshot,
      case when p_billing_snapshot is not null then now() else null end
    );
    return v_dealership_id;
  end if;

  /* Fiecare câmp se schimbă doar dacă am primit ceva pentru el. Un eveniment
     Stripe care nu spune nimic despre plan nu trebuie să șteargă planul.
     Aceeaşi regulă pentru poză: un eveniment fără poză (schimbare de stare,
     anulare) NU şterge poza de la ultima plată reuşită. */
  update public.subscriptions
     set plan_id                = coalesce(v_plan_id, plan_id),
         status                 = coalesce(v_status, status),
         stripe_customer_id     = coalesce(p_stripe_customer_id, stripe_customer_id),
         stripe_subscription_id = coalesce(p_stripe_subscription_id, stripe_subscription_id),
         current_period_end     = coalesce(p_period_end, current_period_end),
         trial_ends_at          = case
                                    when v_status = 'trial'
                                      then coalesce(p_period_end, trial_ends_at)
                                    else trial_ends_at
                                  end,
         billing_snapshot       = coalesce(p_billing_snapshot, billing_snapshot),
         billing_snapshot_at    = case
                                    when p_billing_snapshot is not null then now()
                                    else billing_snapshot_at
                                  end,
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
$function$;

-- ── 2. Treaba de noapte nu mai face cadouri ────────────────────────────────
create or replace function public.expire_trials_to_target_plan()
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  /* 🟥 Aici scria: proba expirată devine `active` încă 30 de zile, cu
     `activated_at = now()`. Fără nicio întrebare despre bani. O probă de 15
     zile se prelungea singură cu 30, în fiecare noapte, automat.

     Acum: proba care s-a terminat şi care NU are abonament la Stripe se
     închide. Planul dorit rămâne scris în `target_plan_code`, ca omul să vadă
     ce alesese şi să poată plăti.

     ⚠️ Probele care AU abonament la Stripe nu se ating: acolo Stripe e şeful,
     iar webhook-ul scrie starea adevărată. Dacă factura întârzie câteva ore,
     cele 7 zile de graţie ale porţii acoperă întârzierea — pe când o închidere
     făcută de noi la 00:05 ar da afară un om care tocmai a fost taxat. */
  update public.subscriptions s
     set status     = 'expired',
         updated_at = now()
   where s.status = 'trial'
     and s.current_period_end <= now()
     and s.stripe_subscription_id is null;
end;
$function$;

-- ── 3. Garda, în bază ──────────────────────────────────────────────────────
--
-- ⚠️ Nu rescriem `admin_activate_subscription` / `admin_extend_subscription`:
-- au semnături pe care o rescriere le-ar putea rata (cea de prelungire are
-- TREI argumente, nu două — un `create or replace` cu două ar fi făcut o
-- funcţie NOUĂ şi ar fi lăsat-o pe cea veche vie). În loc de asta, garda
-- recunoaşte staff-ul Primkron şi scrie ea motivul.
create or replace function public.abonamentul_cere_dovada_platii()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Stările în care omul intră în CRM (vezi ACTIVE_STATES din poartă).
  if new.status not in ('trial', 'active', 'suspended', 'cancelled') then
    return new;
  end if;

  -- Dovada 1: au intrat bani.
  if new.activated_at is not null then
    return new;
  end if;

  -- Dovada 2: e o probă anume, cu termen scris.
  if new.status = 'trial' and new.trial_ends_at is not null then
    return new;
  end if;

  /* Rândurile vechi rămân neatinse — sunt dealeri intraţi prin seed, înainte
     ca regula să existe. Le lăsăm în pace atâta timp cât nu li se deschide uşa
     mai departe: nu reparăm trecutul, dar nu-l lăsăm nici să crească. */
  if tg_op = 'UPDATE'
     and old.status in ('trial', 'active', 'suspended', 'cancelled')
     and new.current_period_end <= old.current_period_end then
    return new;
  end if;

  /* Aici se deschide uşa ACUM, fără motiv scris. Dacă o deschide Primkron, e o
     decizie de om — o notăm, ca rândul să nu rămână fără explicaţie.
     Pe calea Stripe (`service_role`) `auth.uid()` e gol, deci asta nu se
     aplică: acolo dovada rămâne plata. */
  if public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    new.activated_at := now();
    return new;
  end if;

  raise exception
    'Abonament fără dovada plăţii: starea „%" dă acces, dar rândul nu are nici activated_at, nici o probă cu termen.',
    new.status
    using errcode = '23514',
          hint = 'Plata scrie activated_at. O probă scrie trial_ends_at. Altfel, starea trebuie să fie expired.';
end;
$function$;

drop trigger if exists trg_abonamentul_cere_dovada_platii on public.subscriptions;
create trigger trg_abonamentul_cere_dovada_platii
  before insert or update on public.subscriptions
  for each row execute function public.abonamentul_cere_dovada_platii();

comment on trigger trg_abonamentul_cere_dovada_platii on public.subscriptions is
  'Un abonament nu poate da acces fără un motiv scris: activated_at (bani), o probă cu trial_ends_at, ori o activare făcută de saas_admin (care se notează automat). Owner, 12 aug 2026.';
