-- ============================================================================
-- Notifications system overhaul — Slice B1 (foundation)
--
-- Scope:
--   1. Add 3 new enum values: test_drive_today, reservation_expiring_24h,
--      reservation_expiring_2h (Slice B3 will add cron jobs that produce them).
--   2. Add should_notify(user_id, type) helper that reads
--      profiles.notification_preferences. Always-on types bypass the check.
--   3. Drop notification flows the user explicitly cut from the spec:
--      new_lead, service_completed.
--   4. Rewrite check_itp_rca_expiring() to fan out to every agent + owner of
--      the dealership (was: owner only). Each recipient row is wrapped in
--      should_notify() so user-level prefs are respected per recipient.
--
-- Slice B2 will wire should_notify() into the remaining 8 trigger functions
-- (task_assigned / task_assignee_added / overdue_tasks / test_drive_scheduled
--  / team_mention / team_announcement / chat_message / expire_car_reservations).
-- Slice B3 will add the cron jobs for the new types.
-- ============================================================================

-- 1. Enum additions ---------------------------------------------------------
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'test_drive_today';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'reservation_expiring_24h';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'reservation_expiring_2h';

-- 2. should_notify() helper -------------------------------------------------
-- Returns true if a notification of the given type should be delivered to the
-- given user, based on profiles.notification_preferences.channels.<type>.in_app.
-- Defaults to true when prefs are absent or the specific key is missing
-- (defensive: never silently drop a notification because of partial prefs).
CREATE OR REPLACE FUNCTION public.should_notify(
  p_user_id uuid,
  p_type    public.notification_type
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_prefs   jsonb;
  v_channel jsonb;
  v_in_app  text;
BEGIN
  -- Always-on: subscription / payment / approval / saas-admin signup.
  IF p_type IN (
    'subscription_expiring',
    'subscription_expired',
    'payment_failed',
    'payment_received',
    'approval_required',
    'approval_granted',
    'approval_rejected',
    'new_dealer_signup'
  ) THEN
    RETURN true;
  END IF;

  IF p_user_id IS NULL THEN
    RETURN true; -- can't gate without a recipient; let it through (will fail at INSERT anyway)
  END IF;

  SELECT notification_preferences INTO v_prefs
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_prefs IS NULL OR v_prefs = '{}'::jsonb THEN
    RETURN true; -- no prefs saved yet → default-on
  END IF;

  v_channel := v_prefs->'channels'->p_type::text;
  IF v_channel IS NULL THEN
    RETURN true; -- key missing → default-on
  END IF;

  v_in_app := v_channel->>'in_app';
  IF v_in_app IS NULL THEN
    RETURN true; -- in_app field missing → default-on
  END IF;

  RETURN v_in_app::boolean;
END;
$$;

COMMENT ON FUNCTION public.should_notify IS
  'Gate INSERTs into notifications using profiles.notification_preferences.channels.<type>.in_app. Always-on types (subscription/payment/approval/new_dealer_signup) bypass the check. Defaults to true when prefs are missing.';

GRANT EXECUTE ON FUNCTION public.should_notify(uuid, public.notification_type) TO authenticated, service_role;

-- 3. Drop notification flows that are out of spec ---------------------------
-- new_lead: user decision — agents already know when they're assigned a lead.
-- Use CASCADE to drop dependent triggers (name varies across migrations).
DROP FUNCTION IF EXISTS public.notify_new_lead() CASCADE;

-- service_completed: user decision — owners check Service module directly.
DROP FUNCTION IF EXISTS public.notify_service_completed() CASCADE;

-- 4. ITP / RCA fanout -------------------------------------------------------
-- Previous: owner-only. New: every agent + owner of the dealership receives
-- their own row, gated per-user by should_notify().
CREATE OR REPLACE FUNCTION public.check_itp_rca_expiring()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car         RECORD;
  v_recipient   RECORD;
  v_count       INT := 0;
BEGIN
  FOR v_car IN
    SELECT
      c.id,
      c.make,
      c.model,
      c.stock_number,
      c.dealership_id,
      c.itp_expiry_date,
      c.rca_expiry_date
    FROM public.cars c
    WHERE c.deleted_at IS NULL
      AND c.status NOT IN ('sold')
      AND (
        (c.itp_expiry_date IS NOT NULL AND c.itp_expiry_date <= CURRENT_DATE + INTERVAL '30 days')
        OR
        (c.rca_expiry_date IS NOT NULL AND c.rca_expiry_date <= CURRENT_DATE + INTERVAL '30 days')
      )
  LOOP
    -- Fan out across every owner + agent in the dealership.
    FOR v_recipient IN
      SELECT DISTINCT p.id AS user_id
      FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.dealership_id = v_car.dealership_id
        AND ur.role IN ('owner', 'agent')
        AND p.is_active IS NOT FALSE
    LOOP
      -- ITP
      IF v_car.itp_expiry_date IS NOT NULL
         AND v_car.itp_expiry_date <= CURRENT_DATE + INTERVAL '30 days'
         AND public.should_notify(v_recipient.user_id, 'itp_expiring')
      THEN
        IF NOT EXISTS (
          SELECT 1 FROM public.notifications
          WHERE user_id = v_recipient.user_id
            AND related_entity_id = v_car.id
            AND type = 'itp_expiring'
            AND is_read = false
            AND created_at > NOW() - INTERVAL '7 days'
        ) THEN
          INSERT INTO public.notifications (
            user_id, dealership_id, type, title, message,
            action_url, related_entity_type, related_entity_id
          ) VALUES (
            v_recipient.user_id,
            v_car.dealership_id,
            'itp_expiring',
            CASE
              WHEN v_car.itp_expiry_date < CURRENT_DATE THEN 'ITP expirat - ' || v_car.make || ' ' || v_car.model
              ELSE 'ITP expiră în ' || (v_car.itp_expiry_date - CURRENT_DATE) || ' zile - ' || v_car.make || ' ' || v_car.model
            END,
            'ITP pentru #' || COALESCE(v_car.stock_number, '') || ' ' || v_car.make || ' ' || v_car.model
              || CASE
                   WHEN v_car.itp_expiry_date < CURRENT_DATE THEN ' a expirat pe ' || TO_CHAR(v_car.itp_expiry_date, 'DD.MM.YYYY')
                   ELSE ' expiră pe ' || TO_CHAR(v_car.itp_expiry_date, 'DD.MM.YYYY')
                 END
              || '.',
            '/masini/' || v_car.id,
            'car',
            v_car.id
          );
          v_count := v_count + 1;
        END IF;
      END IF;

      -- RCA
      IF v_car.rca_expiry_date IS NOT NULL
         AND v_car.rca_expiry_date <= CURRENT_DATE + INTERVAL '30 days'
         AND public.should_notify(v_recipient.user_id, 'rca_expiring')
      THEN
        IF NOT EXISTS (
          SELECT 1 FROM public.notifications
          WHERE user_id = v_recipient.user_id
            AND related_entity_id = v_car.id
            AND type = 'rca_expiring'
            AND is_read = false
            AND created_at > NOW() - INTERVAL '7 days'
        ) THEN
          INSERT INTO public.notifications (
            user_id, dealership_id, type, title, message,
            action_url, related_entity_type, related_entity_id
          ) VALUES (
            v_recipient.user_id,
            v_car.dealership_id,
            'rca_expiring',
            CASE
              WHEN v_car.rca_expiry_date < CURRENT_DATE THEN 'RCA expirat - ' || v_car.make || ' ' || v_car.model
              ELSE 'RCA expiră în ' || (v_car.rca_expiry_date - CURRENT_DATE) || ' zile - ' || v_car.make || ' ' || v_car.model
            END,
            'RCA pentru #' || COALESCE(v_car.stock_number, '') || ' ' || v_car.make || ' ' || v_car.model
              || CASE
                   WHEN v_car.rca_expiry_date < CURRENT_DATE THEN ' a expirat pe ' || TO_CHAR(v_car.rca_expiry_date, 'DD.MM.YYYY')
                   ELSE ' expiră pe ' || TO_CHAR(v_car.rca_expiry_date, 'DD.MM.YYYY')
                 END
              || '.',
            '/masini/' || v_car.id,
            'car',
            v_car.id
          );
          v_count := v_count + 1;
        END IF;
      END IF;

    END LOOP; -- recipient loop
  END LOOP;   -- car loop

  RETURN jsonb_build_object('notifications_created', v_count);
END;
$$;
