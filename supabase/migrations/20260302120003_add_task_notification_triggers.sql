-- Notify on task assignment
CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  creator_name TEXT;
  task_title TEXT;
BEGIN
  -- Only notify when assigned_to is different from created_by
  IF NEW.assigned_to != NEW.created_by THEN
    SELECT full_name INTO creator_name FROM public.profiles WHERE id = NEW.created_by;

    INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    VALUES (
      NEW.assigned_to,
      NEW.dealership_id,
      'task_assigned',
      'Task nou asignat',
      creator_name || ' ți-a asignat task-ul: ' || NEW.title,
      '/tasks',
      'task',
      NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_task_assigned ON public.tasks;
CREATE TRIGGER trigger_notify_task_assigned
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_task_assigned();

-- Notify when task is overdue (called by cron or edge function)
CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  task_record RECORD;
BEGIN
  FOR task_record IN
    SELECT t.id, t.title, t.assigned_to, t.dealership_id, t.due_date
    FROM public.tasks t
    WHERE t.status NOT IN ('completed', 'cancelled')
      AND t.due_date IS NOT NULL
      AND t.due_date < NOW()
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.related_entity_id = t.id
          AND n.related_entity_type = 'task'
          AND n.type = 'task_overdue'
          AND n.created_at > NOW() - INTERVAL '24 hours'
      )
  LOOP
    INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    VALUES (
      task_record.assigned_to,
      task_record.dealership_id,
      'task_overdue',
      'Task restant!',
      'Task-ul "' || task_record.title || '" a depășit data scadenței.',
      '/tasks',
      'task',
      task_record.id
    );
  END LOOP;
END;
$$;

-- Also add notification types to the check constraint if it exists
-- (safe to run even if constraint doesn't exist)
DO $$
BEGIN
  -- Try to add new notification types
  ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
  ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('itp_expiring', 'rca_expiring', 'new_lead', 'service_completed', 'task_assigned', 'task_overdue', 'task_due_soon', 'general'));
EXCEPTION WHEN OTHERS THEN
  -- Constraint may not exist, that's fine
  NULL;
END;
$$;
