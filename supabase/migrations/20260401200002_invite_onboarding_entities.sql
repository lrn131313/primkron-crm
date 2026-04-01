-- ============================================================
-- Invite Onboarding: add status tracking to dealerships
-- ============================================================

-- 1. Add status column to dealerships (pending = created by invite, not yet onboarded)
-- We keep is_active as-is (used by subscription cron). Status is orthogonal.
ALTER TABLE dealerships
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
  CHECK (status IN ('pending', 'active', 'closed'));

-- Existing dealerships are all 'active'
-- New invite-created dealerships will be 'pending'

-- 2. Function to cleanup stale pending dealerships (no accepted invite after 30 days)
CREATE OR REPLACE FUNCTION public.cleanup_stale_pending_dealerships()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  stale_ids uuid[];
  deleted_count integer;
BEGIN
  -- Only delete dealerships still in 'pending' status after 30 days
  -- If status changed to 'active', they were accepted and should not be cleaned up
  SELECT ARRAY_AGG(d.id) INTO stale_ids
  FROM dealerships d
  WHERE d.status = 'pending'
    AND d.created_at < NOW() - INTERVAL '30 days';

  IF stale_ids IS NULL OR array_length(stale_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- Delete sequentially to respect FK constraints
  DELETE FROM onboarding_progress WHERE dealership_id = ANY(stale_ids);
  DELETE FROM user_roles WHERE user_id IN (
    SELECT id FROM profiles WHERE dealership_id = ANY(stale_ids)
  );
  DELETE FROM profiles WHERE dealership_id = ANY(stale_ids);
  DELETE FROM dealerships WHERE id = ANY(stale_ids);

  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

-- 3. Revoke public execute (security — prevent RPC exposure)
REVOKE EXECUTE ON FUNCTION public.cleanup_stale_pending_dealerships() FROM PUBLIC, anon, authenticated;

-- 4. pg_cron job: run cleanup weekly (Sunday 03:00)
SELECT cron.schedule(
  'cleanup-stale-pending-dealerships',
  '0 3 * * 0',
  $$SELECT public.cleanup_stale_pending_dealerships()$$
);
