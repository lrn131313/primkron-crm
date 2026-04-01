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
  deleted_count integer;
BEGIN
  WITH stale AS (
    SELECT d.id
    FROM dealerships d
    WHERE d.status = 'pending'
      AND d.created_at < NOW() - INTERVAL '30 days'
      -- No user has ever logged into this dealership
      AND NOT EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.dealership_id = d.id
          AND p.last_login IS NOT NULL
      )
  ),
  -- Delete related rows first
  del_onboarding AS (
    DELETE FROM onboarding_progress WHERE dealership_id IN (SELECT id FROM stale)
  ),
  del_roles AS (
    DELETE FROM user_roles WHERE user_id IN (
      SELECT id FROM profiles WHERE dealership_id IN (SELECT id FROM stale)
    )
  ),
  del_profiles AS (
    DELETE FROM profiles WHERE dealership_id IN (SELECT id FROM stale)
  ),
  del_dealerships AS (
    DELETE FROM dealerships WHERE id IN (SELECT id FROM stale)
    RETURNING id
  )
  SELECT COUNT(*) INTO deleted_count FROM del_dealerships;

  RETURN deleted_count;
END;
$$;

-- 3. pg_cron job: run cleanup weekly (Sunday 03:00)
SELECT cron.schedule(
  'cleanup-stale-pending-dealerships',
  '0 3 * * 0',
  $$SELECT public.cleanup_stale_pending_dealerships()$$
);
