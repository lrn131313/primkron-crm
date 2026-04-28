-- ============================================================================
-- Harden notifications RLS — Slice A
--
-- Findings addressed:
--   #1 (CRITICAL) — INSERT policy allowed any authenticated user to insert
--                   notifications for any teammate in the same dealership →
--                   intra-tenant phishing surface via crafted action_url.
--   #6 (MEDIUM)   — UPDATE policy lacked explicit WITH CHECK + column-level
--                   gating, allowing users to mutate title/message/action_url
--                   on their own notifications (self-XSS surface).
--
-- Strategy:
--   1. Restrict INSERT to trigger context (auth.uid() IS NULL) and saas_admin.
--      All legitimate inserts come from SECURITY DEFINER triggers; users have
--      no business creating notifications directly.
--   2. Add explicit WITH CHECK on UPDATE.
--   3. Add BEFORE UPDATE trigger that locks all columns except (is_read,
--      read_at) when called from authenticated context.
-- ============================================================================

-- 1. INSERT — only triggers (SECURITY DEFINER → auth.uid() IS NULL) + saas_admin
DROP POLICY IF EXISTS "Users create notifications for own dealership" ON public.notifications;
CREATE POLICY "Triggers and saas_admin create notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (
    auth.uid() IS NULL          -- trigger / service-role context
    OR is_saas_admin(auth.uid()) -- platform admin
  );

-- 2. UPDATE — explicit WITH CHECK (defense vs Postgres-version drift in USING-as-WITH-CHECK behavior)
DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 3. Column-level lockdown via BEFORE UPDATE trigger
--    Authenticated users may flip is_read / read_at only.
--    Triggers (auth.uid() IS NULL) and saas_admin keep full UPDATE access.
CREATE OR REPLACE FUNCTION public.enforce_notifications_user_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER  -- MUST be invoker to read auth.uid() correctly (DEFINER masks it)
SET search_path = public
AS $$
BEGIN
  -- Skip enforcement for trigger/service-role context and saas_admin
  IF auth.uid() IS NULL OR is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- For authenticated users: only is_read and read_at may change.
  IF NEW.id              IS DISTINCT FROM OLD.id              THEN RAISE EXCEPTION 'notifications.id is immutable'; END IF;
  IF NEW.user_id         IS DISTINCT FROM OLD.user_id         THEN RAISE EXCEPTION 'notifications.user_id is immutable'; END IF;
  IF NEW.dealership_id   IS DISTINCT FROM OLD.dealership_id   THEN RAISE EXCEPTION 'notifications.dealership_id is immutable'; END IF;
  IF NEW.type            IS DISTINCT FROM OLD.type            THEN RAISE EXCEPTION 'notifications.type is immutable'; END IF;
  IF NEW.title           IS DISTINCT FROM OLD.title           THEN RAISE EXCEPTION 'notifications.title is immutable'; END IF;
  IF NEW.message         IS DISTINCT FROM OLD.message         THEN RAISE EXCEPTION 'notifications.message is immutable'; END IF;
  IF NEW.action_url      IS DISTINCT FROM OLD.action_url      THEN RAISE EXCEPTION 'notifications.action_url is immutable'; END IF;
  IF NEW.action_label    IS DISTINCT FROM OLD.action_label    THEN RAISE EXCEPTION 'notifications.action_label is immutable'; END IF;
  IF NEW.related_entity_id   IS DISTINCT FROM OLD.related_entity_id   THEN RAISE EXCEPTION 'notifications.related_entity_id is immutable'; END IF;
  IF NEW.related_entity_type IS DISTINCT FROM OLD.related_entity_type THEN RAISE EXCEPTION 'notifications.related_entity_type is immutable'; END IF;
  IF NEW.created_at      IS DISTINCT FROM OLD.created_at      THEN RAISE EXCEPTION 'notifications.created_at is immutable'; END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notifications_user_columns_lock ON public.notifications;
CREATE TRIGGER notifications_user_columns_lock
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_notifications_user_columns();

COMMENT ON FUNCTION public.enforce_notifications_user_columns IS
  'Locks every column except is_read / read_at against UPDATE from authenticated context. Triggers (auth.uid() IS NULL) and saas_admin bypass.';
