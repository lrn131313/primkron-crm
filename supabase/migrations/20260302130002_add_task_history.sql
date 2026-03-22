-- Task history / audit trail
CREATE TABLE IF NOT EXISTS public.task_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  changed_by UUID REFERENCES public.profiles(id),
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'status_changed', 'assigned', 'completed', 'deleted', 'comment_added', 'attachment_added')),
  field_name TEXT,
  old_value TEXT,
  new_value TEXT,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_task_history_task ON public.task_history(task_id);
CREATE INDEX idx_task_history_dealership ON public.task_history(dealership_id);
CREATE INDEX idx_task_history_created ON public.task_history(created_at DESC);

ALTER TABLE public.task_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view history in their dealership"
  ON public.task_history FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "System can insert history"
  ON public.task_history FOR INSERT
  WITH CHECK (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

-- Auto-log task creation
CREATE OR REPLACE FUNCTION public.log_task_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, description)
  VALUES (NEW.id, NEW.dealership_id, NEW.created_by, 'created', 'Task-ul a fost creat.');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_log_task_created ON public.tasks;
CREATE TRIGGER trigger_log_task_created
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.log_task_created();

-- Auto-log task updates (status, priority, assignee, etc.)
CREATE OR REPLACE FUNCTION public.log_task_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Status change
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status,
      'Statusul s-a schimbat din "' || COALESCE(OLD.status, '-') || '" în "' || COALESCE(NEW.status, '-') || '".');
  END IF;

  -- Priority change
  IF OLD.priority IS DISTINCT FROM NEW.priority THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'priority', OLD.priority, NEW.priority,
      'Prioritatea s-a schimbat din "' || COALESCE(OLD.priority, '-') || '" în "' || COALESCE(NEW.priority, '-') || '".');
  END IF;

  -- Assignee change
  IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'assigned', 'assigned_to', OLD.assigned_to::text, NEW.assigned_to::text,
      'Task-ul a fost reasignat.');
  END IF;

  -- Title change
  IF OLD.title IS DISTINCT FROM NEW.title THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'title', OLD.title, NEW.title,
      'Titlul s-a schimbat.');
  END IF;

  -- Due date change
  IF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'due_date', OLD.due_date::text, NEW.due_date::text,
      'Data scadenței s-a schimbat.');
  END IF;

  -- Completed
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'completed', 'Task-ul a fost finalizat.');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_log_task_updated ON public.tasks;
CREATE TRIGGER trigger_log_task_updated
  AFTER UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.log_task_updated();
