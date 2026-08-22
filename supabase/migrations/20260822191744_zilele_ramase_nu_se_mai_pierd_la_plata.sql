-- Zilele rămase nu se mai pierd când dealerul plătește pe site.
--
-- ## Ce se vedea
--
-- Un dealer cu abonament acordat de noi până pe 30 septembrie intra pe site pe
-- 27 septembrie și cumpăra singur. În bază, data lui devenea 27 octombrie — nu
-- 30 octombrie. Cele 3 zile dăruite se topeau.
--
-- Iar dacă îi dăduserăm mai mult de o lună — să zicem până pe 31 decembrie —
-- data SĂREA ÎNAPOI la 27 octombrie. Plătea și rămânea cu mai puțin acces decât
-- avea gratis.
--
-- ## Proba (22 aug 2026, tranzacție anulată, 0 rânduri rămase)
--
-- Abonament acordat cu termen la +34 de zile → se cheamă
-- `sync_subscription_from_site` cu termenul de la Stripe la +30 de zile:
--
--     înainte 2026-09-25 · după 2026-09-21 · a scăzut: DA · pierdute: 4 zile
--
-- ## De ce se întâmpla
--
-- O singură linie: `current_period_end = coalesce(p_period_end, current_period_end)`
-- — „pune data nouă; dacă n-ai primit una, las-o pe cea veche". Nicăieri nu
-- scria „ia data mai mare". Butonul „Prelungește" din panoul de admin o știe de
-- mult (`GREATEST(now(), v_old_end) + …`, migrarea `20260322200000`); drumul
-- plății de pe site nu.
--
-- ## Ce se schimbă (hotărât de owner, 22 aug 2026)
--
-- 1. **Acordat → plătit**: zilele dăruite și neconsumate se mută la coada
--    perioadei plătite. Ca la sală: dacă îți reînnoiești înainte să expire,
--    zilele rămase nu se aruncă.
-- 2. **Orice reînnoire**: data nu are voie să scadă NICIODATĂ.
--
-- ## Ce NU se schimbă
--
-- `current_period_start` rămâne neatins. Funcția nu primește de la site data de
-- ÎNCEPUT a perioadei Stripe, doar pe cea de sfârșit — n-avem de unde s-o luăm
-- fără să ghicim. ⚠️ Urmarea: descrierea de pe factura de abonament se compune
-- din aceste două coloane, deci pe hârtie ar putea scrie o perioadă mai lungă
-- decât luna facturată. E o felie separată, care cere și o schimbare pe site
-- (trimiterea datei de început) — nu se ghicește aici.

CREATE OR REPLACE FUNCTION public.sync_subscription_from_site(p_user_id uuid, p_plan text DEFAULT NULL::text, p_stripe_status text DEFAULT NULL::text, p_stripe_customer_id text DEFAULT NULL::text, p_stripe_subscription_id text DEFAULT NULL::text, p_period_end timestamp with time zone DEFAULT NULL::timestamp with time zone, p_billing_snapshot jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    -- A plătit ciclul trecut, cardul a picat la reînnoire: grația îl ține.
    when 'past_due' then 'suspended'
    when 'unpaid' then 'suspended'
    when 'paused' then 'suspended'
    -- 🟥 Prima plată n-a reușit NICIODATĂ. Până azi ajungea `suspended`, adică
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

    /* Primul rând al firmei. Dacă starea NU e una în care știm că s-a plătit
       (`active`) sau că e o probă anume (`trial`), nu deschidem ușa: un
       abonament care se naște direct „suspendat" sau „anulat" înseamnă că
       n-am văzut niciodată o plată reușită.

       Se rezolvă aici, nu prin gardă: dacă am lăsa garda să arunce, RPC-ul ar
       da eroare, webhook-ul i-ar răspunde lui Stripe cu 500, iar Stripe ar
       reîncerca trei zile la rând o plată care nu are cum să reușească. */
    v_status_initial := case
      when coalesce(v_status, 'active') in ('active', 'trial') then coalesce(v_status, 'active')
      else 'expired'
    end;

    insert into public.subscriptions (
      dealership_id, plan_id, status, current_period_start, current_period_end,
      trial_ends_at, stripe_customer_id, stripe_subscription_id, activated_at,
      billing_snapshot, billing_snapshot_at, motiv
    ) values (
      v_dealership_id, v_plan_id, v_status_initial, now(),
      /* 🟥 Aici scria `now() + interval '30 days'`. Adică: dacă Stripe nu ne-a
         spus până când e plătit, ne inventam noi o lună. Nu ghicim — fără
         termen primit, perioada se încheie ACUM și omul vede „expirat". */
      coalesce(p_period_end, now()),
      -- O probă trebuie să spună când se termină, altfel nu e o probă.
      case when v_status_initial = 'trial' then coalesce(p_period_end, now()) else null end,
      p_stripe_customer_id, p_stripe_subscription_id,
      case when v_status_initial = 'active' then now() else null end,
      p_billing_snapshot,
      case when p_billing_snapshot is not null then now() else null end,
      /* De unde vine dreptul de acces. Aici raspunsul e mereu acelasi: a
         raspuns casa de marcat. O perioada platita se factureaza, una acordata
         nu — de aceea motivul e o COLOANA, nu o ramura prin cod. */
      'plata'
    );
    return v_dealership_id;
  end if;

  /* Fiecare câmp se schimbă doar dacă am primit ceva pentru el. Un eveniment
     Stripe care nu spune nimic despre plan nu trebuie să șteargă planul.
     Aceeași regulă pentru poză: un eveniment fără poză (schimbare de stare,
     anulare) NU șterge poza de la ultima plată reușită. */
  update public.subscriptions
     set plan_id                = coalesce(v_plan_id, plan_id),
         status                 = coalesce(v_status, status),
         stripe_customer_id     = coalesce(p_stripe_customer_id, stripe_customer_id),
         stripe_subscription_id = coalesce(p_stripe_subscription_id, stripe_subscription_id),
         /* 🟥 Aici scria `coalesce(p_period_end, current_period_end)` — adică
            „pune data nouă peste cea veche". Măsurat 22 aug 2026, într-o
            tranzacție anulată: un dealer cu abonament acordat până pe 25
            septembrie care plătea pe site primea 21 septembrie. Plătea și
            rămânea cu MAI PUȚIN acces decât avea gratis.

            Două reguli acum, hotărâte de owner:

            1. Când o perioadă ACORDATĂ se transformă în una plătită, zilele
               dăruite și neconsumate se mută la coada perioadei plătite. Avea
               până pe 30 septembrie, cumpără pe 27 → ține până pe 30 octombrie,
               nu 27. Comparație: îți prelungești abonamentul la sală înainte să
               expire — zilele rămase nu se aruncă, se pun la capăt.
            2. La orice reînnoire obișnuită, data NU are voie să scadă. Butonul
               „Prelungește" din panou știe asta de mult (`GREATEST(now(), …)`);
               drumul plății de pe site n-o știa.

            `motiv` gol se citește ca „acordat": dacă rândul n-a trecut niciodată
            printr-o plată, n-avem de unde ști că a fost plătit. Repetarea
            aceluiași semnal Stripe nu adună de două ori — la al doilea apel
            `motiv` e deja „plata", deci intră pe ramura cu `greatest`, iar data
            din bază e deja cea mare. */
         current_period_end     = case
                                    when p_period_end is null then current_period_end
                                    when coalesce(motiv, 'acordat') = 'acordat'
                                     and current_period_end > now()
                                      then p_period_end + (current_period_end - now())
                                    else greatest(p_period_end, current_period_end)
                                  end,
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
         /* Pe ce CALE a intrat dreptul de acces. Cand Stripe tine abonamentul
            si el e viu, calea e plata — chiar daca randul a inceput ca o
            acordare manuala si omul a platit ulterior. Fara asta, perioada
            platita ar ramane etichetata „acordat" si n-ar fi facturata.
            Altfel se lasa neatins: un eveniment care nu spune nimic nu
            schimba nimic. */
         motiv                  = case
                                    when p_stripe_subscription_id is not null
                                     and v_status in ('active', 'trial')
                                      then 'plata'
                                    else motiv
                                  end,
         updated_at             = now()
   where id = v_existing.id;

  return v_dealership_id;
end;
$function$
