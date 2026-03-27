-- Fix: fn_log_task_assignee_change crashes when task is deleted (CASCADE)
-- The task row is already gone when the trigger fires on task_assignees DELETE,
-- so SELECT dealership_id FROM tasks returns NULL → NOT NULL violation on task_history.
-- Solution: skip history logging when parent task no longer exists.

CREATE OR REPLACE FUNCTION public.fn_log_task_assignee_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_agent_name    TEXT;
BEGIN
  -- Get dealership_id from the parent task
  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = COALESCE(NEW.task_id, OLD.task_id);

  -- If task was already deleted (CASCADE), skip history logging
  IF v_dealership_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = NEW.user_id;

    INSERT INTO public.task_history (
      task_id, dealership_id, changed_by, action, field_name, new_value, description
    ) VALUES (
      NEW.task_id,
      v_dealership_id,
      COALESCE(auth.uid(), NEW.user_id),
      'assigned',
      'task_assignees',
      NEW.user_id::TEXT,
      'Agent adăugat: ' || COALESCE(v_agent_name, NEW.user_id::TEXT)
    );
  ELSIF TG_OP = 'DELETE' THEN
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = OLD.user_id;

    INSERT INTO public.task_history (
      task_id, dealership_id, changed_by, action, field_name, old_value, description
    ) VALUES (
      OLD.task_id,
      v_dealership_id,
      COALESCE(auth.uid(), OLD.user_id),
      'assigned',
      'task_assignees',
      OLD.user_id::TEXT,
      'Agent eliminat: ' || COALESCE(v_agent_name, OLD.user_id::TEXT)
    );
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;
