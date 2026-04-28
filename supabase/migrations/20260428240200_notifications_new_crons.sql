-- ============================================================================
-- Notifications system overhaul — Slice B3 (new cron jobs)
--
-- Adds three new notification flows that the user requested:
--   * task_due_soon         — daily reminder for tasks due in <= 24h
--   * test_drive_today      — morning reminder for test drives scheduled today
--   * reservation_expiring  — hourly reminder for temporary reservations
--                             (24h then 2h before expiry)
--
-- All inserts go through should_notify() so user prefs are respected.
-- pg_cron schedules: tasks/test-drive run daily, reservation-warnings hourly.
-- ============================================================================

-- 1. notify_tasks_due_soon -------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_tasks_due_soon()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task     RECORD;
  v_assignee RECORD;
BEGIN
  FOR v_task IN
    SELECT t.id, t.title, t.dealership_id, t.due_date
    FROM public.tasks t
    WHERE t.status NOT IN ('completed', 'cancelled')
      AND t.due_date IS NOT NULL
      AND t.due_date >= NOW()
      AND t.due_date <  NOW() + INTERVAL '24 hours'
  LOOP
    FOR v_assignee IN
      SELECT ta.user_id
      FROM public.task_assignees ta
      WHERE ta.task_id = v_task.id
    LOOP
      -- Idempotence per (user, task) within 24h
      IF EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_assignee.user_id
          AND n.related_entity_id = v_task.id
          AND n.related_entity_type = 'task'
          AND n.type = 'task_due_soon'
          AND n.created_at > NOW() - INTERVAL '24 hours'
      ) THEN
        CONTINUE;
      END IF;

      IF NOT public.should_notify(v_assignee.user_id, 'task_due_soon') THEN
        CONTINUE;
      END IF;

      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        v_assignee.user_id,
        v_task.dealership_id,
        'task_due_soon',
        'Task scadent astăzi',
        'Task-ul "' || v_task.title || '" e scadent astăzi.',
        '/sarcini',
        'task',
        v_task.id
      );
    END LOOP;
  END LOOP;
END;
$$;

-- 2. notify_test_drives_today ----------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_test_drives_today()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_td            RECORD;
  v_recipient     UUID;
  v_car_info      TEXT;
  v_customer_name TEXT;
BEGIN
  FOR v_td IN
    SELECT td.id, td.car_id, td.customer_id, td.test_drive_date,
           td.created_by, td.assigned_agent_id, td.dealership_id, td.status
    FROM public.test_drives td
    WHERE td.test_drive_date >= CURRENT_DATE
      AND td.test_drive_date <  CURRENT_DATE + INTERVAL '1 day'
      AND COALESCE(td.status, 'scheduled') NOT IN ('cancelled', 'completed', 'no_show')
  LOOP
    v_recipient := COALESCE(v_td.created_by, v_td.assigned_agent_id);
    IF v_recipient IS NULL THEN
      CONTINUE;
    END IF;

    -- Idempotence per (user, test_drive) within 24h
    IF EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = v_recipient
        AND n.related_entity_id = v_td.id
        AND n.related_entity_type = 'test_drive'
        AND n.type = 'test_drive_today'
        AND n.created_at > NOW() - INTERVAL '24 hours'
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.should_notify(v_recipient, 'test_drive_today') THEN
      CONTINUE;
    END IF;

    SELECT make || ' ' || model INTO v_car_info
    FROM public.cars WHERE id = v_td.car_id;

    SELECT COALESCE(
      NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
      company_name,
      'Client'
    ) INTO v_customer_name
    FROM public.customers WHERE id = v_td.customer_id;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_id, related_entity_type
    ) VALUES (
      v_recipient,
      v_td.dealership_id,
      'test_drive_today',
      'Test drive astăzi',
      'Astăzi: test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
      '/test-drive/' || v_td.id,
      v_td.id,
      'test_drive'
    );
  END LOOP;
END;
$$;

-- 3. notify_reservation_warnings (24h + 2h before expiry, hourly cron) -----
CREATE OR REPLACE FUNCTION public.notify_reservation_warnings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reservation RECORD;
  v_car         RECORD;
BEGIN
  -- 24h warning
  FOR v_reservation IN
    SELECT cr.id, cr.car_id, cr.reserved_by, cr.expires_at
    FROM public.car_reservations cr
    WHERE cr.released_at IS NULL
      AND cr.reservation_type = 'temporary'
      AND cr.expires_at IS NOT NULL
      AND cr.expires_at >  NOW()
      AND cr.expires_at <= NOW() + INTERVAL '24 hours'
      AND cr.expires_at >  NOW() + INTERVAL '2 hours'  -- exclude window covered by 2h warning
  LOOP
    IF v_reservation.reserved_by IS NULL THEN
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = v_reservation.reserved_by
        AND n.related_entity_id = v_reservation.car_id
        AND n.related_entity_type = 'car'
        AND n.type = 'reservation_expiring_24h'
        AND n.created_at > NOW() - INTERVAL '48 hours'
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.should_notify(v_reservation.reserved_by, 'reservation_expiring_24h') THEN
      CONTINUE;
    END IF;

    SELECT id, dealership_id, make, model INTO v_car
    FROM public.cars WHERE id = v_reservation.car_id;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      v_reservation.reserved_by,
      v_car.dealership_id,
      'reservation_expiring_24h',
      'Rezervare expiră în 24h',
      'Rezervarea pentru ' || v_car.make || ' ' || v_car.model || ' expiră în mai puțin de 24 ore.',
      '/masini/' || v_car.id,
      'car',
      v_car.id
    );
  END LOOP;

  -- 2h warning
  FOR v_reservation IN
    SELECT cr.id, cr.car_id, cr.reserved_by, cr.expires_at
    FROM public.car_reservations cr
    WHERE cr.released_at IS NULL
      AND cr.reservation_type = 'temporary'
      AND cr.expires_at IS NOT NULL
      AND cr.expires_at >  NOW()
      AND cr.expires_at <= NOW() + INTERVAL '2 hours'
  LOOP
    IF v_reservation.reserved_by IS NULL THEN
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.user_id = v_reservation.reserved_by
        AND n.related_entity_id = v_reservation.car_id
        AND n.related_entity_type = 'car'
        AND n.type = 'reservation_expiring_2h'
        AND n.created_at > NOW() - INTERVAL '24 hours'
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.should_notify(v_reservation.reserved_by, 'reservation_expiring_2h') THEN
      CONTINUE;
    END IF;

    SELECT id, dealership_id, make, model INTO v_car
    FROM public.cars WHERE id = v_reservation.car_id;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      v_reservation.reserved_by,
      v_car.dealership_id,
      'reservation_expiring_2h',
      'Rezervare expiră în 2h',
      'Rezervarea pentru ' || v_car.make || ' ' || v_car.model || ' expiră în mai puțin de 2 ore.',
      '/masini/' || v_car.id,
      'car',
      v_car.id
    );
  END LOOP;
END;
$$;

-- 4. pg_cron schedules ------------------------------------------------------
-- Cleanup any stale duplicate jobs from prior tries
SELECT cron.unschedule(jobid) FROM cron.job
  WHERE jobname IN ('notify-tasks-due-soon', 'notify-test-drives-today', 'notify-reservation-warnings');

-- Daily 07:00 UTC — task scadent reminders
SELECT cron.schedule(
  'notify-tasks-due-soon',
  '0 7 * * *',
  'SELECT public.notify_tasks_due_soon();'
);

-- Daily 07:30 UTC — test drive azi reminders (offset to space out cron load)
SELECT cron.schedule(
  'notify-test-drives-today',
  '30 7 * * *',
  'SELECT public.notify_test_drives_today();'
);

-- Hourly — reservation 24h + 2h warnings
SELECT cron.schedule(
  'notify-reservation-warnings',
  '0 * * * *',
  'SELECT public.notify_reservation_warnings();'
);
