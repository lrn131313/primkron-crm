-- ============================================================================
-- SECURITY FIX: Remove auth.uid() IS NULL bypass from RLS policies
-- Perplexity + quad review identified that anon role has INSERT/UPDATE/DELETE
-- on tasks and task_assignees. The "OR auth.uid() IS NULL" clause allows
-- anon to bypass RLS. SECURITY DEFINER triggers don't need this escape —
-- they bypass RLS entirely by design.
-- ============================================================================

-- Fix 1: task_assignees INSERT policy — remove anon bypass
DROP POLICY IF EXISTS "Creators and owners can add task assignees" ON public.task_assignees;
DROP POLICY IF EXISTS "Task creator and owner manage assignees" ON public.task_assignees;
CREATE POLICY "Task creator and owner manage assignees"
ON public.task_assignees FOR INSERT
WITH CHECK (
  (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_assignees.task_id
        AND t.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
        AND (t.created_by = auth.uid() OR is_dealership_owner(auth.uid()))
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles p2
      WHERE p2.id = task_assignees.user_id
        AND p2.dealership_id IN (SELECT p3.dealership_id FROM public.profiles p3 WHERE p3.id = auth.uid())
    )
  )
  OR is_saas_admin(auth.uid())
);

-- Fix 2: tasks UPDATE policy — remove anon bypass
DROP POLICY IF EXISTS "Users update own tasks" ON public.tasks;
CREATE POLICY "Users update own tasks"
ON public.tasks FOR UPDATE
USING (
  (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    AND (
      created_by = auth.uid()
      OR is_dealership_owner(auth.uid())
    )
  )
  OR is_saas_admin(auth.uid())
);

-- Fix 3: Also fix tasks INSERT policy (pre-existing issue from subscription_gating migration)
DROP POLICY IF EXISTS "Users can create tasks" ON public.tasks;
CREATE POLICY "Users can create tasks"
ON public.tasks FOR INSERT
WITH CHECK (
  (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
  )
  OR is_saas_admin(auth.uid())
);
