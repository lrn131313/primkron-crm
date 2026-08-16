-- Clopoţelul din bara de sus devine un singur lucru: anunţurile PRIMKRON
-- către dealeri. Nimic altceva nu mai scrie în el.
--
-- Hotărâre owner, 16 august 2026: „scoatem toată partea de notificări pentru
-- useri. Acel clopot de notificări din header va fi doar pt update-uri la CRM
-- pe care eu ca owner SaaS le voi trimite."
--
-- ## De ce era stricat oricum
--
-- Erau 13 comutatoare în Setări. Măsurat pe baza vie (70 de notificări, de la
-- 29 aprilie încoace): DOUĂ dintre funcţiile care le alimentau nu erau legate
-- de niciun ceas — `notify_overdue_tasks` şi `check_itp_rca_expiring` stăteau
-- acolo ca un paznic angajat şi nepus niciodată de tură. Alte şase n-au produs
-- nimic. Doar trei au sunat vreodată.
--
-- ## Ce NU se atinge
--
-- Masa `notifications`, RLS-ul ei, clopoţelul, marcarea ca citit, timpul real —
-- toate rămân. Se schimbă doar CINE scrie în ea: de acum, nimeni automat.
--
-- ⚠️ `expire_car_reservations` NU se şterge. Ea face treaba adevărată — dă
-- drumul rezervării şi pune maşina înapoi pe „disponibil". I se scoate doar
-- bucata care trimitea notificarea. Confundarea celor două ar fi lăsat maşini
-- rezervate pe veci.

-- ── 1. Declanşatoarele ───────────────────────────────────────────────────────
drop trigger if exists on_task_created_notify              on public.tasks;
drop trigger if exists on_task_reassigned_notify           on public.tasks;
drop trigger if exists trg_notify_task_assignee_added      on public.task_assignees;
drop trigger if exists on_test_drive_created_notify        on public.contracts;
drop trigger if exists trigger_notify_test_drive_scheduled_v2 on public.test_drives;
drop trigger if exists trg_notify_chat_message             on public.team_messages;
drop trigger if exists trg_notify_team_announcement        on public.team_messages;
drop trigger if exists trg_notify_team_mention             on public.team_message_mentions;

-- ── 2. Ceasurile (pg_cron) ───────────────────────────────────────────────────
-- Doar cele care existau NUMAI ca să trimită notificări.
select cron.unschedule('notify-tasks-due-soon');
select cron.unschedule('notify-test-drives-today');
select cron.unschedule('notify-reservation-warnings');
select cron.unschedule('subscription-expiry-notifications');

-- ── 3. Rezervările expiră mai departe, dar în tăcere ─────────────────────────
create or replace function public.expire_car_reservations()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_count       INT := 0;
  v_reservation RECORD;
BEGIN
  FOR v_reservation IN
    SELECT cr.id, cr.car_id, cr.reserved_by
    FROM public.car_reservations cr
    WHERE cr.released_at IS NULL
      AND cr.reservation_type = 'temporary'
      AND cr.expires_at IS NOT NULL
      AND cr.expires_at < now()
    FOR UPDATE OF cr SKIP LOCKED
  LOOP
    -- Dă drumul rezervării
    UPDATE public.car_reservations
    SET released_at = now(), release_reason = 'expired'
    WHERE id = v_reservation.id;

    -- Pune maşina înapoi pe „disponibil"
    UPDATE public.cars
    SET status = 'available', sold_to = NULL
    WHERE id = v_reservation.car_id AND status = 'reserved';

    -- (Aici se trimitea o notificare agentului. Nu se mai trimite.)
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$function$;

-- ── 4. Funcţiile rămase fără treabă ──────────────────────────────────────────
drop function if exists public.notify_task_assigned();
drop function if exists public.notify_task_reassigned();
drop function if exists public.notify_task_assignee_added();
drop function if exists public.notify_test_drive_scheduled();
drop function if exists public.notify_test_drive_scheduled_v2();
drop function if exists public.notify_chat_message();
drop function if exists public.notify_team_announcement();
drop function if exists public.notify_team_mention();
drop function if exists public.notify_tasks_due_soon();
drop function if exists public.notify_test_drives_today();
drop function if exists public.notify_reservation_warnings();
drop function if exists public.notify_overdue_tasks();
drop function if exists public.check_itp_rca_expiring();
drop function if exists public.send_subscription_expiry_notifications();
drop function if exists public.should_notify(uuid, public.notification_type);

-- ── 5. Ce e deja scris ───────────────────────────────────────────────────────
-- 70 de notificări, de tipuri care nu mai există în produs. Fără ştergere,
-- clopoţelul s-ar deschide cu test drive-uri din aprilie.
delete from public.notifications;

-- ── 6. Preferinţele n-au ce prefera ──────────────────────────────────────────
-- Coloana rămasă după ce conceptul a murit e felul în care, peste un an,
-- cineva scrie cod care o citeşte şi crede că înseamnă ceva.
alter table public.profiles drop column if exists notification_preferences;
