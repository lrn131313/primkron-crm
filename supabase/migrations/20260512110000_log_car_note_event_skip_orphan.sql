-- =============================================================================
-- log_car_note_event — skip activity_log INSERT when parent car no longer exists.
--
-- Live test 2026-05-12 (Alfa Romeo SDADASDA, full delete) surfaced:
--   ERROR: insert or update on table "activity_log" violates foreign key
--   constraint "activity_log_car_id_fkey"
--   DETAIL: Key (car_id)=(e41b493e-...) is not present in table "cars".
--   CONTEXT: PL/pgSQL function log_car_note_event() ... INSERT activity_log
--
-- Root cause: when DELETE FROM cars cascades to car_notes, the AFTER DELETE
-- trigger `trigger_log_car_note_delete` fires per-note. It tries to log
-- 'note_deleted' to activity_log with car_id = the deleted car's id. But
-- the FK activity_log.car_id → cars.id is ON DELETE SET NULL — so it
-- prevents INSERTs that point at non-existent cars (FK validation on
-- INSERT, not just DELETE).
--
-- Fix: on the DELETE branch, short-circuit before the INSERT when the
-- parent car row is gone. The car_delete activity_log breadcrumb (written
-- by delete_car_cascade RPC) already records "notes: N" in its metadata,
-- so we lose nothing by skipping the per-note delete log in the cascade
-- case. Direct note deletions (user clicks "șterge notă" while the car
-- still exists) keep their log line.
--
-- This is a defensive belt-and-suspenders pattern other AFTER DELETE
-- triggers on cascade-target tables should adopt if more turn up.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.log_car_note_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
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
    -- The parent car may already be deleted (cascade from delete_car_cascade).
    -- INSERT INTO activity_log would then violate activity_log_car_id_fkey
    -- (SET NULL on parent delete but FK still checked on INSERT). The
    -- per-note delete log is redundant in that case — the car-level
    -- delete log records the cascade counts.
    IF NOT EXISTS (SELECT 1 FROM public.cars WHERE id = _car_id) THEN
      RETURN OLD;
    END IF;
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
$function$;

COMMIT;
