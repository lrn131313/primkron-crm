-- Make car note create/update/delete appear in the per-car Activity feed by
-- writing into `activity_log` via a trigger. Replaces the client-side
-- `logActivity()` calls in useCarNotes.ts (removed in the same commit).
--
-- INV-41 parity with Customer / Tasks — every module's Activity feed must
-- show notes. Tasks uses task_history; Cars uses the shared activity_log
-- (same table Customer writes to).

-- Security note: INSERT on activity_log is revoked from `authenticated`
-- (see 20260402180000_log_activity_rpc.sql); only SECURITY DEFINER paths
-- may write. This trigger function therefore runs SECURITY DEFINER.

CREATE OR REPLACE FUNCTION public.log_car_note_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _car_id        uuid;
  _dealership_id uuid;
  _user_id       uuid;
  _user_name     text;
  _action        text;
  _description   text;
  _preview       text;
BEGIN
  _user_id := auth.uid();

  IF TG_OP = 'INSERT' THEN
    _car_id        := NEW.car_id;
    _dealership_id := NEW.dealership_id;
    _action        := 'note_created';
    _preview       := CASE
                        WHEN length(NEW.content) > 40 THEN substr(NEW.content, 1, 40) || '…'
                        ELSE NEW.content
                      END;
    _description   := 'Notă adăugată: ' || _preview;
  ELSIF TG_OP = 'UPDATE' THEN
    _car_id        := NEW.car_id;
    _dealership_id := NEW.dealership_id;
    _action        := 'note_updated';
    _description   := 'Notă editată';
  ELSIF TG_OP = 'DELETE' THEN
    _car_id        := OLD.car_id;
    _dealership_id := OLD.dealership_id;
    _action        := 'note_deleted';
    _description   := 'Notă ștearsă';
  END IF;

  IF _user_id IS NOT NULL THEN
    SELECT COALESCE(p.full_name, 'Utilizator')
      INTO _user_name
      FROM public.profiles p
     WHERE p.id = _user_id;
  END IF;

  INSERT INTO public.activity_log (
    dealership_id, user_id, user_name,
    action_type,   entity_type, entity_id,
    car_id,        description
  ) VALUES (
    _dealership_id, _user_id, COALESCE(_user_name, 'Sistem'),
    _action,        'cars',   _car_id,
    _car_id,        _description
  );

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trigger_log_car_note_insert ON public.car_notes;
CREATE TRIGGER trigger_log_car_note_insert
  AFTER INSERT ON public.car_notes
  FOR EACH ROW EXECUTE FUNCTION public.log_car_note_event();

DROP TRIGGER IF EXISTS trigger_log_car_note_update ON public.car_notes;
CREATE TRIGGER trigger_log_car_note_update
  AFTER UPDATE ON public.car_notes
  FOR EACH ROW
  WHEN (OLD.content IS DISTINCT FROM NEW.content)
  EXECUTE FUNCTION public.log_car_note_event();

DROP TRIGGER IF EXISTS trigger_log_car_note_delete ON public.car_notes;
CREATE TRIGGER trigger_log_car_note_delete
  AFTER DELETE ON public.car_notes
  FOR EACH ROW EXECUTE FUNCTION public.log_car_note_event();
