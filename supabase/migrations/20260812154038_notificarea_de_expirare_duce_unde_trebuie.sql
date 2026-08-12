-- Notificarea de expirare ducea într-un zid
-- ============================================================================
--
-- ## Ce se vedea
--
-- Dealerul primea în CRM „Abonament expiră în 3 zile", dădea clic pe ea şi
-- ajungea la o pagină inexistentă. Ruta scrisă în notificare era
-- `/settings/plan`, dar rutele aplicaţiei sunt româneşti de mult:
-- `/setari/plan`. Nu există niciun `/settings` în router — verificat.
--
-- E exact clasa de bug care ne-a mai costat o dată, la adresele din mailuri
-- (`/reset-password` vs `/resetare-parola`): o adresă scrisă de mână într-un
-- loc pe care testele de rute nu-l ating, fiindcă stă în SQL, nu în TypeScript.
--
-- ## Şi două lucruri care nu mai erau adevărate
--
-- 1. Mesajul spunea „Contactați-ne pentru reînnoire". Nu mai e nevoie: omul
--    plăteşte singur, din „Planul meu".
-- 2. Nu exista NICIO notificare pentru cardul picat la reînnoire. De când
--    accesul se opreşte în ziua în care se termină plata (12 aug 2026), asta e
--    cea mai importantă veste pe care i-o putem da: dacă nu-şi schimbă cardul,
--    mâine nu mai intră. Se trimite acum şi pentru `suspended`.

create or replace function public.send_subscription_expiry_notifications()
returns void
language plpgsql
security definer
set search_path to ''
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_rec       record;
  v_days_left integer;
  v_title     text;
  v_message   text;
  v_type      text;
  v_today     date;
begin
  v_today := current_date;

  for v_rec in
    select
      s.dealership_id,
      d.company_name,
      s.current_period_end,
      s.status,
      ur.user_id as owner_id
    from public.subscriptions s
    join public.dealerships d on d.id = s.dealership_id and d.deleted_at is null
    -- 🟥 `user_roles` NU are `dealership_id` — are doar `user_id` şi `role`.
    -- Legătura cu firma trece prin fişa omului. Îmbinarea greşită de mai
    -- înainte a făcut ca treaba de noapte să crape de 143 de ori din 143.
    join public.profiles p on p.dealership_id = s.dealership_id
    join public.user_roles ur on ur.user_id = p.id and ur.role = 'owner'
    -- `suspended` = plata reînnoirii a eşuat. Până acum tăceam exact pe cazul
    -- în care omul ar fi putut repara cu un card nou în două minute.
    where s.status in ('trial', 'active', 'suspended')
      and s.current_period_end::date between v_today and v_today + interval '7 days'
  loop
    v_days_left := (v_rec.current_period_end::date - v_today)::integer;

    if v_days_left not in (7, 3, 1, 0) then
      continue;
    end if;

    if v_rec.status = 'suspended' then
      -- Cazul urgent: are ceva de FĂCUT, şi are puţin timp.
      v_type  := 'subscription_expiring';
      v_title := 'Plata nu a trecut — ' || v_rec.company_name;
      v_message := case
        when v_days_left = 0 then
          'Plata abonamentului nu a reușit, iar perioada plătită se încheie astăzi. '
          || 'Schimbă cardul ca să nu pierzi accesul.'
        else
          'Plata abonamentului nu a reușit. Mai ai ' || v_days_left::text
          || case when v_days_left = 1 then ' zi' else ' zile' end
          || ' de acces. Schimbă cardul din „Planul meu".'
      end;
    elsif v_days_left = 0 then
      v_type    := 'subscription_expired';
      v_title   := 'Abonamentul expiră azi — ' || v_rec.company_name;
      -- Fără „contactați-ne": plata se face singur, din aplicaţie.
      v_message := 'Perioada plătită se încheie astăzi. Reînnoiește din „Planul meu" '
                   || 'ca să lucrezi mai departe.';
    else
      v_type    := 'subscription_expiring';
      v_title   := 'Abonament expiră în ' || v_days_left::text
                   || case when v_days_left = 1 then ' zi' else ' zile' end
                   || ' — ' || v_rec.company_name;
      v_message := 'Perioada plătită se încheie în ' || v_days_left::text
                   || case when v_days_left = 1 then ' zi' else ' zile' end
                   || '. Reînnoiește din „Planul meu" ca să nu se întrerupă accesul.';
    end if;

    -- Una pe zi, de fiecare fel: cronul poate fi rulat de mână fără să spameze.
    if exists (
      select 1
      from public.notifications n
      where n.user_id       = v_rec.owner_id
        and n.dealership_id = v_rec.dealership_id
        and n.type::text    = v_type
        and n.created_at::date = v_today
    ) then
      continue;
    end if;

    insert into public.notifications (
      user_id, dealership_id, type, title, message, action_url,
      related_entity_type, related_entity_id
    ) values (
      v_rec.owner_id,
      v_rec.dealership_id,
      v_type::public.notification_type,
      v_title,
      v_message,
      -- 🟥 Aici scria `/settings/plan`. Ruta e românească: `/setari/plan`.
      '/setari/plan',
      'subscription',
      null
    );
  end loop;
end;
$function$;
