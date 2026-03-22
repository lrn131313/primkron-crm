-- =============================================================================
-- Fix migration: address Gemini review issues on test_drives table
-- 1. INSERT policy: enforce created_by = auth.uid()
-- 2. Backfill created_by from migrated contract data
-- 3. Fix dual FK on assigned_agent_id (add ON DELETE SET NULL to profiles FK)
-- 4. Add in_progress count to get_test_drive_kpis RPC
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. INSERT policy: verify created_by matches current user
-- ─────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "test_drives_insert" ON public.test_drives;
CREATE POLICY "test_drives_insert"
  ON public.test_drives FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND (created_by = auth.uid() OR created_by IS NULL)
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Backfill created_by from the original contract's assigned_agent_id
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE public.test_drives td
SET created_by = c.assigned_agent_id
FROM public.contracts c
WHERE c.id = td.contract_id
  AND td.created_by IS NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Fix dual FK on assigned_agent_id — drop profiles FK, recreate with
--    ON DELETE SET NULL (matches the auth.users FK behaviour)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.test_drives
  DROP CONSTRAINT IF EXISTS test_drives_assigned_agent_id_profiles_fkey;

ALTER TABLE public.test_drives
  ADD CONSTRAINT test_drives_assigned_agent_id_profiles_fkey
  FOREIGN KEY (assigned_agent_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Add in_progress count to get_test_drive_kpis RPC
-- ─────────────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.get_test_drive_kpis(UUID);
CREATE FUNCTION public.get_test_drive_kpis(p_dealership_id UUID)
RETURNS TABLE(
  total BIGINT,
  scheduled BIGINT,
  in_progress BIGINT,
  completed BIGINT,
  cancelled BIGINT,
  no_show BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COUNT(*)::BIGINT AS total,
    COUNT(*) FILTER (WHERE status = 'scheduled')::BIGINT AS scheduled,
    COUNT(*) FILTER (WHERE status = 'in_progress')::BIGINT AS in_progress,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT AS completed,
    COUNT(*) FILTER (WHERE status = 'cancelled')::BIGINT AS cancelled,
    COUNT(*) FILTER (WHERE status = 'no_show')::BIGINT AS no_show
  FROM public.test_drives
  WHERE dealership_id = p_dealership_id;
$$;
