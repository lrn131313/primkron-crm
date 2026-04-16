-- Rewrite task_history status/priority descriptions to concise "X actualizată: <label>" form
-- (was verbose "Statusul s-a schimbat din „X" în „Y"."). Also adds missing 'in_progress' label.

CREATE OR REPLACE FUNCTION public.log_task_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _status_labels   jsonb := '{"pending":"În așteptare","in_progress":"În lucru","completed":"Finalizat","cancelled":"Anulat"}'::jsonb;
  _priority_labels jsonb := '{"low":"Scăzută","medium":"Medie","high":"Ridicată"}'::jsonb;
  _new_label text;
BEGIN
  -- Status change → "Sarcină actualizată: <label>"
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    _new_label := COALESCE(_status_labels ->> NEW.status, NEW.status, '-');
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'status_changed', 'status', OLD.status, NEW.status,
      'Sarcină actualizată: ' || _new_label);
  END IF;

  -- Priority change → "Prioritate actualizată: <label>"
  IF OLD.priority IS DISTINCT FROM NEW.priority THEN
    _new_label := COALESCE(_priority_labels ->> NEW.priority, NEW.priority, '-');
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, new_value, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'updated', 'priority', OLD.priority, NEW.priority,
      'Prioritate actualizată: ' || _new_label);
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

  -- Completed (fires alongside status_changed when transitioning to 'completed')
  IF NEW.status = 'completed' AND OLD.status != 'completed' THEN
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, description)
    VALUES (NEW.id, NEW.dealership_id, auth.uid(), 'completed', 'Task-ul a fost finalizat.');
  END IF;

  RETURN NEW;
END;
$$;

-- Backfill: rewrite existing verbose rows to concise form
UPDATE public.task_history
SET description = 'Sarcină actualizată: ' ||
  CASE new_value
    WHEN 'pending'     THEN 'În așteptare'
    WHEN 'in_progress' THEN 'În lucru'
    WHEN 'completed'   THEN 'Finalizat'
    WHEN 'cancelled'   THEN 'Anulat'
    ELSE COALESCE(new_value, '-')
  END
WHERE action = 'status_changed'
  AND description LIKE 'Statusul s-a schimbat%';

UPDATE public.task_history
SET description = 'Prioritate actualizată: ' ||
  CASE new_value
    WHEN 'low'    THEN 'Scăzută'
    WHEN 'medium' THEN 'Medie'
    WHEN 'high'   THEN 'Ridicată'
    ELSE COALESCE(new_value, '-')
  END
WHERE action = 'updated'
  AND field_name = 'priority'
  AND description LIKE 'Prioritatea s-a schimbat%';
