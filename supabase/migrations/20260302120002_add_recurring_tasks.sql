-- Add recurrence fields to tasks
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence_type TEXT CHECK (recurrence_type IN ('none', 'daily', 'weekly', 'monthly')) DEFAULT 'none';
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence_interval INTEGER DEFAULT 1;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS recurrence_end_date TIMESTAMPTZ;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS is_recurring_instance BOOLEAN DEFAULT FALSE;

-- Index for recurring task queries
CREATE INDEX IF NOT EXISTS idx_tasks_recurrence ON public.tasks(recurrence_type) WHERE recurrence_type != 'none';
CREATE INDEX IF NOT EXISTS idx_tasks_parent ON public.tasks(parent_task_id) WHERE parent_task_id IS NOT NULL;

-- Function to create next recurring task instance
CREATE OR REPLACE FUNCTION public.create_next_recurring_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_due TIMESTAMPTZ;
  parent_task RECORD;
BEGIN
  -- Only trigger when a recurring task is completed
  IF NEW.status = 'completed' AND OLD.status != 'completed' AND NEW.recurrence_type != 'none' AND NEW.recurrence_type IS NOT NULL THEN
    -- Calculate next due date
    CASE NEW.recurrence_type
      WHEN 'daily' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' days')::INTERVAL;
      WHEN 'weekly' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval * 7 || ' days')::INTERVAL;
      WHEN 'monthly' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' months')::INTERVAL;
      ELSE next_due := NULL;
    END CASE;

    -- Check if within recurrence end date
    IF next_due IS NOT NULL AND (NEW.recurrence_end_date IS NULL OR next_due <= NEW.recurrence_end_date) THEN
      INSERT INTO public.tasks (
        dealership_id, title, description, task_type, priority, status,
        created_by, assigned_to, related_customer_id, related_car_id,
        due_date, recurrence_type, recurrence_interval, recurrence_end_date,
        parent_task_id, is_recurring_instance
      ) VALUES (
        NEW.dealership_id, NEW.title, NEW.description, NEW.task_type, NEW.priority, 'pending',
        NEW.created_by, NEW.assigned_to, NEW.related_customer_id, NEW.related_car_id,
        next_due, NEW.recurrence_type, NEW.recurrence_interval, NEW.recurrence_end_date,
        COALESCE(NEW.parent_task_id, NEW.id), TRUE
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger
DROP TRIGGER IF EXISTS trigger_create_next_recurring_task ON public.tasks;
CREATE TRIGGER trigger_create_next_recurring_task
  AFTER UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.create_next_recurring_task();
