-- ============================================================================
-- FIX: Review findings from quad review
-- 1. Add FOR UPDATE lock in update_task_assignees
-- 2. Move notification trigger from tasks to task_assignees
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. FIX: update_task_assignees — add row-level lock to prevent race conditions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_task_assignees(
  p_task_id UUID,
  p_assignee_ids UUID[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_caller_id UUID := auth.uid();
BEGIN
  -- Validate at least one assignee
  IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Lock the task row to prevent concurrent modifications
  SELECT dealership_id INTO v_dealership_id
  FROM tasks WHERE id = p_task_id FOR UPDATE;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  -- Verify caller belongs to SAME dealership AND is creator or owner
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = v_caller_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = p_task_id
      AND (t.created_by = v_caller_id OR is_dealership_owner(v_caller_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized to modify assignees';
  END IF;

  -- Remove assignees no longer in the list
  DELETE FROM task_assignees
  WHERE task_id = p_task_id
    AND user_id <> ALL(p_assignee_ids);

  -- Add new assignees
  INSERT INTO task_assignees (task_id, user_id)
  SELECT p_task_id, unnest(p_assignee_ids)
  ON CONFLICT (task_id, user_id) DO NOTHING;

  -- Keep assigned_to column in sync (first assignee) during transition
  UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
END;
$$;

-- ============================================================================
-- 2. FIX: Move notification from tasks INSERT trigger to task_assignees INSERT
-- This avoids the race condition where notifications fire before assignees exist
-- ============================================================================

-- Drop the old trigger on tasks (it fires too early)
DROP TRIGGER IF EXISTS trigger_notify_task_assigned ON public.tasks;

-- Create new notification function on task_assignees
CREATE OR REPLACE FUNCTION public.notify_task_assignee_added()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task RECORD;
  v_creator_name TEXT;
BEGIN
  -- Fetch task details
  SELECT t.id, t.title, t.dealership_id, t.created_by
  INTO v_task
  FROM public.tasks t
  WHERE t.id = NEW.task_id;

  -- Don't notify the creator about their own assignment
  IF NEW.user_id = v_task.created_by THEN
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
    '/tasks',
    'task',
    v_task.id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_task_assignee_added ON public.task_assignees;
CREATE TRIGGER trg_notify_task_assignee_added
  AFTER INSERT ON public.task_assignees
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_task_assignee_added();

COMMIT;
