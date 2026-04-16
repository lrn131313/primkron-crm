-- Make note create/update/delete appear in Task activity feed by writing to
-- task_history alongside the existing activity_log entries (useTaskNotes).
--
-- User feedback 2026-04-17: "adăugarea de note și ștergere nu apare în activitate pe
-- task-uri. Asta e obligatoriu pe orice modul."

-- 1) Expand task_history action CHECK to allow note_* values
ALTER TABLE public.task_history DROP CONSTRAINT IF EXISTS task_history_action_check;
ALTER TABLE public.task_history
  ADD CONSTRAINT task_history_action_check
  CHECK (action IN (
    'created', 'updated', 'status_changed', 'assigned', 'completed', 'deleted',
    'comment_added', 'attachment_added',
    'note_created', 'note_updated', 'note_deleted'
  ));

-- 2) Function: log note mutation into task_history. Runs as SECURITY DEFINER so
-- it can write regardless of the caller's RLS on task_history.
CREATE OR REPLACE FUNCTION public.log_task_note_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _task_id uuid;
  _dealership_id uuid;
  _action text;
  _description text;
  _preview text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    _task_id := NEW.task_id;
    _dealership_id := NEW.dealership_id;
    _action := 'note_created';
    _preview := CASE WHEN length(NEW.content) > 40 THEN substr(NEW.content, 1, 40) || '…' ELSE NEW.content END;
    _description := 'Notă adăugată: ' || _preview;
  ELSIF TG_OP = 'UPDATE' THEN
    _task_id := NEW.task_id;
    _dealership_id := NEW.dealership_id;
    _action := 'note_updated';
    _description := 'Notă editată.';
  ELSIF TG_OP = 'DELETE' THEN
    _task_id := OLD.task_id;
    _dealership_id := OLD.dealership_id;
    _action := 'note_deleted';
    _description := 'Notă ștearsă.';
  END IF;

  INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, description)
  VALUES (_task_id, _dealership_id, auth.uid(), _action, _description);

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

-- 3) Triggers on task_notes
DROP TRIGGER IF EXISTS trigger_log_task_note_insert ON public.task_notes;
CREATE TRIGGER trigger_log_task_note_insert
  AFTER INSERT ON public.task_notes
  FOR EACH ROW EXECUTE FUNCTION public.log_task_note_event();

DROP TRIGGER IF EXISTS trigger_log_task_note_update ON public.task_notes;
CREATE TRIGGER trigger_log_task_note_update
  AFTER UPDATE ON public.task_notes
  FOR EACH ROW
  WHEN (OLD.content IS DISTINCT FROM NEW.content)
  EXECUTE FUNCTION public.log_task_note_event();

DROP TRIGGER IF EXISTS trigger_log_task_note_delete ON public.task_notes;
CREATE TRIGGER trigger_log_task_note_delete
  AFTER DELETE ON public.task_notes
  FOR EACH ROW EXECUTE FUNCTION public.log_task_note_event();
