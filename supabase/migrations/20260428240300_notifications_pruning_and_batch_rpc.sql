-- ============================================================================
-- Notifications system overhaul — Slice C (pruning + batch RPC)
--
-- 1. prune_old_notifications() — weekly cron job that keeps the table small.
--    * read    notifications older than 30 days  → DELETE
--    * unread  notifications older than 90 days  → DELETE
-- 2. mark_notifications_read(p_ids uuid[]) — single-roundtrip batch RPC for
--    the popover. SECURITY DEFINER + manual auth.uid() gate (INV-54).
-- 3. dismiss_notifications(p_ids uuid[]) — same pattern, hard delete.
-- ============================================================================

-- 1. Pruning cron ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prune_old_notifications()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_read_deleted   INT := 0;
  v_unread_deleted INT := 0;
BEGIN
  WITH d AS (
    DELETE FROM public.notifications
    WHERE is_read = true
      AND COALESCE(read_at, created_at) < NOW() - INTERVAL '30 days'
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_read_deleted FROM d;

  WITH d AS (
    DELETE FROM public.notifications
    WHERE is_read = false
      AND created_at < NOW() - INTERVAL '90 days'
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_unread_deleted FROM d;

  RETURN jsonb_build_object(
    'read_deleted',   v_read_deleted,
    'unread_deleted', v_unread_deleted
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prune_old_notifications() FROM PUBLIC, authenticated, anon;
GRANT  EXECUTE ON FUNCTION public.prune_old_notifications() TO service_role;

-- 2. mark_notifications_read --------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_notifications_read(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN 0;
  END IF;

  UPDATE public.notifications
  SET is_read = true,
      read_at = NOW()
  WHERE id = ANY(p_ids)
    AND user_id = auth.uid()  -- INV-54: explicit ownership gate inside DEFINER
    AND is_read = false;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_notifications_read(uuid[]) TO authenticated;

-- 3. dismiss_notifications ---------------------------------------------------
CREATE OR REPLACE FUNCTION public.dismiss_notifications(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR cardinality(p_ids) = 0 THEN
    RETURN 0;
  END IF;

  DELETE FROM public.notifications
  WHERE id = ANY(p_ids)
    AND user_id = auth.uid();  -- INV-54: explicit ownership gate

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.dismiss_notifications(uuid[]) TO authenticated;

-- 4. Schedule pruning weekly (Sunday 03:30 UTC, off-peak) -------------------
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'prune-old-notifications';
SELECT cron.schedule(
  'prune-old-notifications',
  '30 3 * * 0',
  'SELECT public.prune_old_notifications();'
);

-- 5. Index hint: ensure cron's pruning DELETE has a usable index ------------
CREATE INDEX IF NOT EXISTS idx_notifications_prune
  ON public.notifications (is_read, created_at)
  WHERE is_read = false;

CREATE INDEX IF NOT EXISTS idx_notifications_prune_read
  ON public.notifications (read_at)
  WHERE is_read = true;
