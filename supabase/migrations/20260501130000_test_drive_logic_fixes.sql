-- ============================================================================
-- Test Drive Slice 3 — Logic + atomicity + notes-dup cleanup (audit 2026-05-01)
-- ============================================================================
--
--  TD-NOTES-DUP [MED]   `test_drives.notes` and `test_drives.customer_feedback`
--                       columns were written by 5 RPCs and read by 2 UI sites,
--                       in parallel with `test_drive_notes` table rows.
--                       Single-source-of-truth: drop the columns, route all
--                       writes through `test_drive_notes`. Backfill any
--                       existing column data into the table BEFORE drop
--                       (atomic — same migration).
--
--  TD-F1 [HIGH]         `notify_test_drive_scheduled_v2` AFTER INSERT trigger
--                       had no EXCEPTION swallow — notification table issue
--                       could roll back the parent test_drive INSERT.
--                       Add `EXCEPTION WHEN OTHERS THEN RAISE WARNING
--                       'test drive notify failed [SQLSTATE=%]: %'` so
--                       Supabase → Sentry log forwarders can group by code
--                       and the notify failure cannot break TD creation.
--
--  TD-G1 [MED]          `test_drive_incidents.car_id` FK was ON DELETE
--                       CASCADE — deleting a car nuked the incident audit
--                       trail. Switch to ON DELETE SET NULL so the incident
--                       record remains for audit purposes (legal liability)
--                       even if the car is later removed.
--
--  TD-S5 [MED]          `test_drive_notes_insert` policy had a legacy
--                       `OR contract_id IN (...)` branch from before the
--                       table was split into standalone `test_drives`.
--                       Drop the dead branch — only `test_drive_id` path
--                       is used.
-- ============================================================================

BEGIN;

-- ── 1. Backfill: column data → test_drive_notes (NOT EXISTS guard) ─────────
--
-- Preserve any existing data in `notes` / `customer_feedback` columns by
-- copying it into `test_drive_notes` rows BEFORE dropping the columns.
-- The NOT EXISTS guard prevents creating duplicates if the same content
-- already exists in the table.

INSERT INTO public.test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by, created_at)
SELECT
  td.id,
  td.dealership_id,
  TRIM(td.notes),
  'note',
  td.created_by,
  td.created_at
FROM public.test_drives td
WHERE td.notes IS NOT NULL
  AND TRIM(td.notes) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.test_drive_notes tn
    WHERE tn.test_drive_id = td.id
      AND tn.content = TRIM(td.notes)
      AND tn.note_type = 'note'
  );

INSERT INTO public.test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by, created_at)
SELECT
  td.id,
  td.dealership_id,
  TRIM(td.customer_feedback),
  'feedback',
  td.created_by,
  td.created_at
FROM public.test_drives td
WHERE td.customer_feedback IS NOT NULL
  AND TRIM(td.customer_feedback) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.test_drive_notes tn
    WHERE tn.test_drive_id = td.id
      AND tn.content = TRIM(td.customer_feedback)
      AND tn.note_type = 'feedback'
  );

-- ── 2. Patch RPCs to NOT write to columns BEFORE dropping ──────────────────
-- Sequence matters: patch RPCs first so they no longer reference the columns,
-- then ALTER TABLE drops are safe.

-- 2a. schedule_test_drive — drop notes column write (note already inserted
-- into test_drive_notes via the IF block below; column write was redundant).
CREATE OR REPLACE FUNCTION public.schedule_test_drive(
  p_customer_id uuid,
  p_car_id uuid,
  p_test_drive_date timestamp with time zone,
  p_notes text DEFAULT NULL::text,
  p_customer_feedback text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_test_drive_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_customer_belongs_to_dealership(p_customer_id, v_dealership_id);
  PERFORM _assert_car_available(p_car_id, v_dealership_id);

  INSERT INTO test_drives (
    dealership_id, customer_id, car_id,
    test_drive_date,
    status, created_by
  ) VALUES (
    v_dealership_id, p_customer_id, p_car_id,
    p_test_drive_date,
    'scheduled', v_user_id
  )
  RETURNING id INTO v_test_drive_id;

  IF p_notes IS NOT NULL AND length(trim(p_notes)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_notes), 'note', v_user_id);
  END IF;

  IF p_customer_feedback IS NOT NULL AND length(trim(p_customer_feedback)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_test_drive_id, v_dealership_id, trim(p_customer_feedback), 'feedback', v_user_id);
  END IF;

  PERFORM log_activity(
    'create', 'test_drive', v_test_drive_id,
    p_customer_id, p_car_id, 'Test drive programat'
  );

  RETURN jsonb_build_object('id', v_test_drive_id, 'status', 'scheduled');
END;
$function$;

-- 2b. complete_test_drive — drop customer_feedback column write, INSERT
-- into test_drive_notes (note_type='feedback') instead.
CREATE OR REPLACE FUNCTION public.complete_test_drive(
  p_test_drive_id uuid,
  p_test_drive_km_end integer DEFAULT NULL::integer,
  p_customer_feedback text DEFAULT NULL::text,
  p_test_drive_interested boolean DEFAULT NULL::boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_current_status TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  SELECT status INTO v_current_status FROM test_drives WHERE id = p_test_drive_id FOR UPDATE;

  UPDATE test_drives
     SET status = 'completed',
         test_drive_km_end = COALESCE(p_test_drive_km_end, test_drive_km_end),
         test_drive_interested = COALESCE(p_test_drive_interested, test_drive_interested),
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  IF p_customer_feedback IS NOT NULL AND length(trim(p_customer_feedback)) > 0 THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (p_test_drive_id, v_dealership_id, trim(p_customer_feedback), 'feedback', v_user_id);
  END IF;

  PERFORM log_activity(
    'complete', 'test_drive', p_test_drive_id,
    NULL, NULL,
    CASE
      WHEN p_test_drive_km_end IS NOT NULL
        THEN 'Test drive actualizat: Finalizat (KM final: ' || p_test_drive_km_end || ')'
      ELSE 'Test drive actualizat: Finalizat'
    END
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'completed');
END;
$function$;

-- 2c. create_or_replace_test_drive — drop notes/customer_feedback column
-- writes; the auto-cancel marker becomes a row in test_drive_notes too.
CREATE OR REPLACE FUNCTION public.create_or_replace_test_drive(
  p_customer_id uuid,
  p_car_id uuid,
  p_assigned_agent_id uuid DEFAULT NULL::uuid,
  p_test_drive_date timestamp with time zone DEFAULT NULL::timestamp with time zone,
  p_test_drive_route text DEFAULT NULL::text,
  p_test_drive_duration integer DEFAULT NULL::integer,
  p_test_drive_km_start integer DEFAULT NULL::integer,
  p_notes text DEFAULT NULL::text,
  p_force_replace boolean DEFAULT false,
  p_customer_feedback text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_caller_id UUID := auth.uid();
  v_dealership_id UUID;
  v_existing RECORD;
  v_new_id UUID;
  v_car_status TEXT;
  v_violated_constraint TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_caller_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  IF p_car_id IS NULL THEN
    RAISE EXCEPTION 'TD_CAR_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id
      AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF p_assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = p_assigned_agent_id
      AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  SELECT status INTO v_car_status
  FROM cars
  WHERE id = p_car_id AND dealership_id = v_dealership_id
  FOR UPDATE;

  IF v_car_status IS NULL THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF v_car_status = 'sold' THEN
    RAISE EXCEPTION 'TD_CAR_SOLD';
  END IF;

  SELECT td.id, td.customer_id, td.status
  INTO v_existing
  FROM test_drives td
  WHERE td.dealership_id = v_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled')
  ORDER BY td.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_existing.id IS NOT NULL THEN
    IF NOT p_force_replace THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
    END IF;

    UPDATE test_drives
    SET status = 'cancelled',
        updated_at = NOW()
    WHERE id = v_existing.id;

    -- Auto-cancel marker now lives in test_drive_notes (was: appended
    -- to test_drives.notes column, which has been dropped).
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, content, note_type, created_by)
    VALUES (v_existing.id, v_dealership_id, '[Anulat automat — înlocuit cu test drive nou]', 'note', v_caller_id);

    INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
    SELECT
      v_dealership_id,
      v_caller_id,
      COALESCE(p.full_name, 'Utilizator'),
      'test_drive_cancelled',
      'test_drive',
      v_existing.id,
      p_car_id,
      v_existing.customer_id,
      'Test drive actualizat: Anulat (înlocuit automat)'
    FROM profiles p WHERE p.id = v_caller_id;
  END IF;

  BEGIN
    INSERT INTO test_drives (
      dealership_id, customer_id, car_id, assigned_agent_id,
      test_drive_date, test_drive_route, test_drive_duration,
      test_drive_km_start, status, created_by
    ) VALUES (
      v_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS v_violated_constraint = CONSTRAINT_NAME;
      IF v_violated_constraint = 'ux_test_drives_one_active_per_car' THEN
        RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
      ELSE
        RAISE;
      END IF;
  END;

  IF p_notes IS NOT NULL AND TRIM(p_notes) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, v_dealership_id, v_caller_id, TRIM(p_notes), 'note');
  END IF;

  IF p_customer_feedback IS NOT NULL AND TRIM(p_customer_feedback) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, v_dealership_id, v_caller_id, TRIM(p_customer_feedback), 'feedback');
  END IF;

  INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
  SELECT
    v_dealership_id,
    v_caller_id,
    COALESCE(p.full_name, 'Utilizator'),
    'test_drive_created',
    'test_drive',
    v_new_id,
    p_car_id,
    p_customer_id,
    CASE WHEN v_existing.id IS NOT NULL
      THEN 'Test drive programat (înlocuiește un test drive anterior)'
      ELSE 'Test drive programat'
    END
  FROM profiles p WHERE p.id = v_caller_id;

  RETURN jsonb_build_object(
    'id', v_new_id,
    'replaced_id', v_existing.id,
    'status', 'created'
  );
END;
$function$;

-- ── 3. Drop the columns ────────────────────────────────────────────────────
-- Safe now that all RPCs no longer reference them.

ALTER TABLE public.test_drives DROP COLUMN IF EXISTS notes;
ALTER TABLE public.test_drives DROP COLUMN IF EXISTS customer_feedback;

-- ── 4. notify_test_drive_scheduled_v2 — Sentry-readable exception swallow ──

CREATE OR REPLACE FUNCTION public.notify_test_drive_scheduled_v2()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_car_info      TEXT;
  v_customer_name TEXT;
  v_recipient     UUID;
BEGIN
  IF NEW.test_drive_date IS NULL THEN
    RETURN NEW;
  END IF;

  v_recipient := COALESCE(NEW.created_by, NEW.assigned_agent_id);
  IF v_recipient IS NULL OR NOT public.should_notify(v_recipient, 'test_drive_scheduled') THEN
    RETURN NEW;
  END IF;

  SELECT make || ' ' || model INTO v_car_info
  FROM public.cars WHERE id = NEW.car_id;

  SELECT COALESCE(
    NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
    company_name,
    'Client'
  ) INTO v_customer_name
  FROM public.customers WHERE id = NEW.customer_id;

  BEGIN
    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_id, related_entity_type
    ) VALUES (
      v_recipient,
      NEW.dealership_id,
      'test_drive_scheduled',
      'Test drive programat',
      'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
      '/test-drive/' || NEW.id,
      NEW.id,
      'test_drive'
    );
  EXCEPTION WHEN OTHERS THEN
    -- TD-F1: surface SQLSTATE alongside SQLERRM so Supabase → Sentry log
    -- forwarders can group errors by code instead of matching free-text.
    -- Trigger MUST NOT fail the parent INSERT — swallow but loudly.
    RAISE WARNING 'test drive notify failed [SQLSTATE=%]: %', SQLSTATE, SQLERRM;
  END;

  RETURN NEW;
END;
$function$;

-- ── 5. test_drive_incidents.car_id FK: CASCADE → SET NULL (TD-G1) ──────────
-- Make column nullable + change FK action so deleting a car preserves
-- the incident audit trail (legal liability).

ALTER TABLE public.test_drive_incidents ALTER COLUMN car_id DROP NOT NULL;

ALTER TABLE public.test_drive_incidents
  DROP CONSTRAINT IF EXISTS test_drive_incidents_car_id_fkey;

ALTER TABLE public.test_drive_incidents
  ADD CONSTRAINT test_drive_incidents_car_id_fkey
  FOREIGN KEY (car_id)
  REFERENCES public.cars(id)
  ON DELETE SET NULL;

-- ── 6. test_drive_notes_insert — drop legacy contract_id branch (TD-S5) ────

DROP POLICY IF EXISTS test_drive_notes_insert ON public.test_drive_notes;

CREATE POLICY test_drive_notes_insert ON public.test_drive_notes
  FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_notes.dealership_id
      )
      AND created_by = auth.uid()
      AND test_drive_id IN (
        SELECT td.id FROM test_drives td
        WHERE td.dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

COMMIT;
