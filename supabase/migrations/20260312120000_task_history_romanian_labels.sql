-- Replace task update trigger to use Romanian labels for status/priority changes
-- and also track description edits.

CREATE OR REPLACE FUNCTION public.log_task_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _status_labels  jsonb := '{"pending":"În așteptare","completed":"Finalizat","cancelled":"Anulat"}'::jsonb;
  _priority_labels jsonb := '{"low":"Scăzută","medium":"Medie","high":"Ridicată"}'::jsonb;
  _old_label text;
  _new_label text;
BEGIN
  -- Status change
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    _old_label := COALESCE(_status_labels ->> OLD.status, OLD.status, '-');
    _new_label := COALESCE(_status_labels ->> NEW.status, NEW.status, '-');
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status,
      'Statusul s-a schimbat din „' || _old_label || '" în „' || _new_label || '".');
  END IF;

  -- Priority change
  IF OLD.priority IS DISTINCT FROM NEW.priority THEN
    _old_label := COALESCE(_priority_labels ->> OLD.priority, OLD.priority, '-');
    _new_label := COALESCE(_priority_labels ->> NEW.priority, NEW.priority, '-');
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'priority', OLD.priority, NEW.priority,
      'Prioritatea s-a schimbat din „' || _old_label || '" în „' || _new_label || '".');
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

  -- Description change
  IF OLD.description IS DISTINCT FROM NEW.description THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'description', NULL, NULL,
      'Descrierea a fost actualizată.');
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
