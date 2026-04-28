-- ============================================================================
-- Notifications system overhaul — Slice B2 (prefs-aware existing triggers)
--
-- Wraps every INSERT into public.notifications inside should_notify() so user
-- preferences in profiles.notification_preferences.channels.<type>.in_app are
-- honored at the database layer.
--
-- Functions touched:
--   notify_task_assigned, notify_task_assignee_added, notify_task_reassigned,
--   notify_overdue_tasks, notify_test_drive_scheduled (legacy on contracts),
--   notify_test_drive_scheduled_v2 (active, on test_drives),
--   notify_team_mention, notify_team_announcement, notify_chat_message,
--   expire_car_reservations.
--
-- Always-on types (subscription / payment / approval / new_dealer_signup) are
-- handled by separate functions and bypass should_notify() internally.
-- ============================================================================

-- 1. notify_task_assigned --------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_name TEXT;
  v_assignee     RECORD;
BEGIN
  SELECT full_name INTO v_creator_name
  FROM public.profiles WHERE id = NEW.created_by;

  FOR v_assignee IN
    SELECT ta.user_id
    FROM public.task_assignees ta
    WHERE ta.task_id = NEW.id
      AND ta.user_id <> NEW.created_by
  LOOP
    IF public.should_notify(v_assignee.user_id, 'task_assigned') THEN
      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        v_assignee.user_id,
        NEW.dealership_id,
        'task_assigned',
        'Task nou asignat',
        v_creator_name || ' ți-a asignat task-ul: ' || NEW.title,
        '/sarcini',
        'task',
        NEW.id
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

-- 2. notify_task_assignee_added --------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_task_assignee_added()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task         RECORD;
  v_creator_name TEXT;
BEGIN
  SELECT t.id, t.title, t.dealership_id, t.created_by
  INTO v_task
  FROM public.tasks t WHERE t.id = NEW.task_id;

  IF NEW.user_id = v_task.created_by THEN
    RETURN NEW;
  END IF;

  IF NOT public.should_notify(NEW.user_id, 'task_assigned') THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(full_name, 'Un utilizator') INTO v_creator_name
  FROM public.profiles WHERE id = v_task.created_by;

  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_type, related_entity_id
  ) VALUES (
    NEW.user_id,
    v_task.dealership_id,
    'task_assigned',
    'Task nou asignat',
    v_creator_name || ' ți-a asignat task-ul: ' || v_task.title,
    '/sarcini',
    'task',
    v_task.id
  );

  RETURN NEW;
END;
$$;

-- 3. notify_task_reassigned (legacy single-assignee path) -------------------
CREATE OR REPLACE FUNCTION public.notify_task_reassigned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assigner_name TEXT;
BEGIN
  IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to
     AND NEW.assigned_to IS NOT NULL
     AND NEW.assigned_to <> auth.uid()
     AND public.should_notify(NEW.assigned_to, 'task_assigned')
  THEN
    SELECT full_name INTO v_assigner_name
    FROM public.profiles WHERE id = auth.uid();

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_id, related_entity_type
    ) VALUES (
      NEW.assigned_to,
      NEW.dealership_id,
      'task_assigned',
      'Task reasignat',
      COALESCE(v_assigner_name, 'Cineva') || ' ți-a reasignat: ' || NEW.title,
      '/sarcini',
      NEW.id,
      'task'
    );
  END IF;

  RETURN NEW;
END;
$$;

-- 4. notify_overdue_tasks (cron) -------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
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
      AND t.due_date < NOW()
  LOOP
    FOR v_assignee IN
      SELECT ta.user_id
      FROM public.task_assignees ta
      WHERE ta.task_id = v_task.id
    LOOP
      -- Per-recipient idempotence (one task_overdue per task per user per 24h)
      IF EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_assignee.user_id
          AND n.related_entity_id = v_task.id
          AND n.related_entity_type = 'task'
          AND n.type = 'task_overdue'
          AND n.created_at > NOW() - INTERVAL '24 hours'
      ) THEN
        CONTINUE;
      END IF;

      IF NOT public.should_notify(v_assignee.user_id, 'task_overdue') THEN
        CONTINUE;
      END IF;

      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        v_assignee.user_id,
        v_task.dealership_id,
        'task_overdue',
        'Task restant!',
        'Task-ul "' || v_task.title || '" a depășit data scadenței.',
        '/sarcini',
        'task',
        v_task.id
      );
    END LOOP;
  END LOOP;
END;
$$;

-- 5. notify_test_drive_scheduled (legacy contracts trigger) -----------------
CREATE OR REPLACE FUNCTION public.notify_test_drive_scheduled()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_info     TEXT;
  v_customer_name TEXT;
  v_recipient    UUID;
BEGIN
  IF NEW.document_type <> 'test_drive' OR NEW.test_drive_date IS NULL THEN
    RETURN NEW;
  END IF;

  v_recipient := NEW.created_by;
  IF v_recipient IS NULL OR NOT public.should_notify(v_recipient, 'test_drive_scheduled') THEN
    RETURN NEW;
  END IF;

  SELECT make || ' ' || model INTO v_car_info
  FROM public.cars WHERE id = NEW.car_id;

  SELECT COALESCE(
    NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
    company_name,
    'Client'
  ) INTO v_customer_name
  FROM public.customers WHERE id = NEW.customer_id;

  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_id, related_entity_type
  ) VALUES (
    v_recipient,
    NEW.dealership_id,
    'test_drive_scheduled',
    'Test drive programat',
    'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
    '/test-drive/' || NEW.id,
    NEW.id,
    'contract'
  );

  RETURN NEW;
END;
$$;

-- 6. notify_test_drive_scheduled_v2 (active, on test_drives) ----------------
CREATE OR REPLACE FUNCTION public.notify_test_drive_scheduled_v2()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_info      TEXT;
  v_customer_name TEXT;
  v_recipient     UUID;
BEGIN
  IF NEW.test_drive_date IS NULL THEN
    RETURN NEW;
  END IF;

  v_recipient := COALESCE(NEW.created_by, NEW.assigned_agent_id);
  IF v_recipient IS NULL OR NOT public.should_notify(v_recipient, 'test_drive_scheduled') THEN
    RETURN NEW;
  END IF;

  SELECT make || ' ' || model INTO v_car_info
  FROM public.cars WHERE id = NEW.car_id;

  SELECT COALESCE(
    NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
    company_name,
    'Client'
  ) INTO v_customer_name
  FROM public.customers WHERE id = NEW.customer_id;

  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_id, related_entity_type
  ) VALUES (
    v_recipient,
    NEW.dealership_id,
    'test_drive_scheduled',
    'Test drive programat',
    'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
    '/test-drive/' || NEW.id,
    NEW.id,
    'test_drive'
  );

  RETURN NEW;
END;
$$;

-- 7. notify_team_mention ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_team_mention()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_message     RECORD;
  v_sender_name TEXT;
BEGIN
  SELECT tm.sender_id, tm.content, tm.channel_id, tm.dealership_id
  INTO v_message
  FROM public.team_messages tm WHERE tm.id = NEW.message_id;

  IF v_message.sender_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  IF NOT public.should_notify(NEW.user_id, 'team_mention') THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_sender_name
  FROM public.profiles WHERE id = v_message.sender_id;

  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_type, related_entity_id
  ) VALUES (
    NEW.user_id,
    v_message.dealership_id,
    'team_mention',
    COALESCE(v_sender_name, 'Cineva') || ' te-a menționat',
    LEFT(v_message.content, 100),
    '/mesaje?channel=' || v_message.channel_id,
    'team_message',
    NEW.message_id
  );

  RETURN NEW;
END;
$$;

-- 8. notify_team_announcement (broadcast) -----------------------------------
CREATE OR REPLACE FUNCTION public.notify_team_announcement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_name TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.team_channels
    WHERE id = NEW.channel_id AND type = 'announcements'
  ) THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_sender_name
  FROM public.profiles WHERE id = NEW.sender_id;

  -- Per-recipient gating via should_notify()
  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_type, related_entity_id
  )
  SELECT
    cm.user_id,
    NEW.dealership_id,
    'team_announcement',
    'Anunț nou de la ' || COALESCE(v_sender_name, 'Cineva'),
    LEFT(NEW.content, 100),
    '/mesaje?channel=' || NEW.channel_id,
    'team_message',
    NEW.id
  FROM public.team_channel_members cm
  WHERE cm.channel_id = NEW.channel_id
    AND cm.user_id <> NEW.sender_id
    AND public.should_notify(cm.user_id, 'team_announcement');

  RETURN NEW;
END;
$$;

-- 9. notify_chat_message (private DM) ---------------------------------------
CREATE OR REPLACE FUNCTION public.notify_chat_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_channel_type TEXT;
  v_sender_name  TEXT;
  v_member       RECORD;
BEGIN
  SELECT type INTO v_channel_type
  FROM public.team_channels WHERE id = NEW.channel_id;

  IF v_channel_type <> 'private' THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_sender_name
  FROM public.profiles WHERE id = NEW.sender_id;

  FOR v_member IN
    SELECT user_id FROM public.team_channel_members
    WHERE channel_id = NEW.channel_id AND user_id <> NEW.sender_id
  LOOP
    -- Skip if user already gets a mention notification for this message
    IF EXISTS (
      SELECT 1 FROM public.team_message_mentions
      WHERE message_id = NEW.id AND user_id = v_member.user_id
    ) THEN
      CONTINUE;
    END IF;

    IF NOT public.should_notify(v_member.user_id, 'new_chat_message') THEN
      CONTINUE;
    END IF;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      v_member.user_id,
      NEW.dealership_id,
      'new_chat_message',
      COALESCE(v_sender_name, 'Cineva') || ' ți-a trimis un mesaj',
      LEFT(NEW.content, 100),
      '/mesaje?channel=' || NEW.channel_id,
      'team_message',
      NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

-- 10. expire_car_reservations (cron, expired type — already kept) -----------
CREATE OR REPLACE FUNCTION public.expire_car_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
    -- Release reservation
    UPDATE public.car_reservations
    SET released_at = now(), release_reason = 'expired'
    WHERE id = v_reservation.id;

    -- Set car back to available
    UPDATE public.cars
    SET status = 'available', sold_to = NULL
    WHERE id = v_reservation.car_id AND status = 'reserved';

    -- Notify the agent who reserved (gated by prefs)
    IF v_reservation.reserved_by IS NOT NULL
       AND public.should_notify(v_reservation.reserved_by, 'reservation_expired')
    THEN
      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      )
      SELECT
        v_reservation.reserved_by,
        c.dealership_id,
        'reservation_expired',
        'Rezervare expirată',
        'Rezervarea pentru ' || c.make || ' ' || c.model || ' a expirat automat (48h)',
        '/masini/' || c.id,
        'car',
        c.id
      FROM public.cars c
      WHERE c.id = v_reservation.car_id;
    END IF;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;
