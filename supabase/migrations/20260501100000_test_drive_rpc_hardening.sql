-- ============================================================================
-- Test Drive Slice 1a — Non-breaking SQL hardening (audit findings 2026-05-01)
-- ============================================================================
--
-- Closes the following findings from the Test Drive audit register:
--
--  TD-RACE-1 [CRIT]  Lock the row before reading status across 5 state-machine
--                    RPCs (cancel/no_show/reschedule/complete/report_incident)
--                    via FOR UPDATE. Today the validator is no-op so a TOCTOU
--                    race is moot for state machine; defense-in-depth keeps it.
--
--  TD-X1 cleanup     Drop the dead `PERFORM _validate_test_drive_status_transition`
--                    calls in cancel/no_show (validator returns; no-op).
--
--  TD-INC-1 [HIGH]   `report_test_drive_incident` no longer mutates
--                    `cars.status`. Per product decision, raportarea de
--                    incident NU mai schimbă statusul mașinii — rămâne în
--                    starea în care era.
--
--  TD-RACE-2 [MED]   `create_or_replace_test_drive` v_existing SELECT now has
--                    LIMIT 1 — defense-in-depth even though
--                    `ux_test_drives_one_active_per_car` partial unique index
--                    enforces single active row.
--
--  TD-OVER-1 [MED]   `unique_violation` handler now uses GET STACKED
--                    DIAGNOSTICS to verify the violated constraint name
--                    matches the active-car index before re-raising.
--
--  TD-INC-2 [MED]    `service_orders.order_number` now appends a 6-char
--                    UUID suffix to avoid same-second collisions
--                    (UNIQUE constraint on dealership_id + order_number).
--
--  TD-AUTH-NULL [LOW]  Every RPC now explicitly raises 'TD_UNAUTHENTICATED'
--                    if `auth.uid()` returns NULL — defense-in-depth.
--
--  TD-INC-3 [LOW]    `service_orders.km_at_reception` now uses
--                    COALESCE(km_end, km_start, 0) — accepts incidents
--                    raised on in-progress test drives where km_end is NULL.
--
--  TD-S1 [HIGH]      All 4 helper functions (`_assert_*`, `_validate_*`)
--                    now have explicit SET search_path = public, pg_temp.
--
--  TD-M4 [HIGH]      `test_drive_notes_update` USING expression now includes
--                    a dealership filter, mirroring the WITH CHECK side.
--
-- Non-goals (deferred to later slices):
--  - TD-NOTES-DUP cleanup → Slice 3 (column drop + UI strip)
--  - TD-S2/M1/M2/M3 tenant boundary changes → Slice 1b
--  - TD-X4 drop check_in_test_drive → Slice 2
--  - TD-X3 drop 'incident' from status CHECK → Slice 2
-- ============================================================================

BEGIN;

-- ── 1. Helpers — SET search_path = public, pg_temp ─────────────────────────

CREATE OR REPLACE FUNCTION public._assert_car_available(p_car_id uuid, p_dealership_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF EXISTS (
    SELECT 1 FROM test_drives
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'in_progress'
    FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'Car is currently in use for another test drive';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public._assert_customer_belongs_to_dealership(p_customer_id uuid, p_dealership_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Customer not found or access denied';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public._assert_test_drive_belongs_to_dealership(p_test_drive_id uuid, p_dealership_id uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM test_drives
    WHERE id = p_test_drive_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Test drive not found or access denied';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public._validate_test_drive_status_transition(p_current_status text, p_new_status text)
RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Permissive policy: agents can correct status freely.
  -- Kept as a hook for future re-enablement; today it is a no-op.
  RETURN;
END;
$function$;

-- ── 2. cancel_test_drive ───────────────────────────────────────────────────
-- Changes: AUTH-NULL guard, FOR UPDATE on status read, drop dead PERFORM.

CREATE OR REPLACE FUNCTION public.cancel_test_drive(p_test_drive_id uuid, p_reason text DEFAULT NULL::text)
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
     SET status = 'cancelled',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'cancel', 'test_drive', p_test_drive_id,
    NULL, NULL,
    CASE
      WHEN p_reason IS NOT NULL AND TRIM(p_reason) <> ''
        THEN 'Test drive actualizat: Anulat — ' || p_reason
      ELSE 'Test drive actualizat: Anulat'
    END
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'cancelled');
END;
$function$;

-- ── 3. no_show_test_drive ──────────────────────────────────────────────────
-- Changes: AUTH-NULL guard, FOR UPDATE on status read, drop dead PERFORM.

CREATE OR REPLACE FUNCTION public.no_show_test_drive(p_test_drive_id uuid)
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
     SET status = 'no_show',
         updated_at = NOW()
   WHERE id = p_test_drive_id;

  PERFORM log_activity(
    'no_show', 'test_drive', p_test_drive_id,
    NULL, NULL, 'Test drive actualizat: Neprezentat'
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'no_show');
END;
$function$;

-- ── 4. reschedule_test_drive ───────────────────────────────────────────────
-- Changes: AUTH-NULL guard, FOR UPDATE on status read.
-- Body keeps the recovery branch (cancelled/no_show → scheduled) — already
-- correct; verification subagent confirmed both reviewer flags FALSE_POSITIVE.

CREATE OR REPLACE FUNCTION public.reschedule_test_drive(
  p_test_drive_id uuid,
  p_test_drive_date timestamp with time zone,
  p_test_drive_route text DEFAULT NULL::text,
  p_test_drive_duration integer DEFAULT NULL::integer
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

  IF v_current_status = 'scheduled' THEN
    UPDATE test_drives
       SET test_drive_date = p_test_drive_date,
           test_drive_route = COALESCE(p_test_drive_route, test_drive_route),
           test_drive_duration = COALESCE(p_test_drive_duration, test_drive_duration),
           updated_at = NOW()
     WHERE id = p_test_drive_id;
  ELSIF v_current_status IN ('cancelled', 'no_show') THEN
    UPDATE test_drives
       SET status = 'scheduled',
           test_drive_date = p_test_drive_date,
           test_drive_route = COALESCE(p_test_drive_route, test_drive_route),
           test_drive_duration = COALESCE(p_test_drive_duration, test_drive_duration),
           updated_at = NOW()
     WHERE id = p_test_drive_id;
  ELSE
    RAISE EXCEPTION 'Can only reschedule a scheduled, cancelled, or no_show test drive (current: %)', v_current_status;
  END IF;

  PERFORM log_activity(
    'rescheduled', 'test_drive', p_test_drive_id,
    NULL, NULL,
    'Test drive actualizat: Reprogramat pentru ' || to_char(p_test_drive_date, 'DD.MM.YYYY HH24:MI')
  );

  RETURN jsonb_build_object('id', p_test_drive_id, 'status', 'scheduled');
END;
$function$;

-- ── 5. complete_test_drive ─────────────────────────────────────────────────
-- Changes: AUTH-NULL guard, FOR UPDATE on status read.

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
         customer_feedback = COALESCE(p_customer_feedback, customer_feedback),
         test_drive_interested = COALESCE(p_test_drive_interested, test_drive_interested),
         updated_at = NOW()
   WHERE id = p_test_drive_id;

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

-- ── 6. report_test_drive_incident ──────────────────────────────────────────
-- Changes:
--  TD-INC-1: REMOVED the `UPDATE cars SET status = 'in_compliance'` block.
--           Per product decision, after incident the car keeps its prior
--           status — no automatic mutation. Service order is created for
--           repair tracking; status workflow handled by service module.
--  TD-INC-2: order_number now appends a 6-char hex from gen_random_uuid()
--           to avoid collisions when 2 incidents are reported in same second.
--  TD-INC-3: km_at_reception = COALESCE(km_end, km_start, 0) — accepts
--           incidents raised on in-progress TDs where km_end is NULL.
--  TD-RACE-1: SELECT now uses FOR UPDATE on the parent test_drive row.

CREATE OR REPLACE FUNCTION public.report_test_drive_incident(
  p_test_drive_id uuid,
  p_description text,
  p_responsible_party text DEFAULT 'client'::text,
  p_damage_zones text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_incident_id UUID;
  v_car_id UUID;
  v_customer_id UUID;
  v_service_order_id UUID;
  v_km_start INTEGER;
  v_km_end INTEGER;
  v_km_for_service INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = v_user_id;
  PERFORM _assert_test_drive_belongs_to_dealership(p_test_drive_id, v_dealership_id);

  IF p_responsible_party NOT IN ('client', 'agent', 'third_party') THEN
    RAISE EXCEPTION 'Invalid responsible_party: %', p_responsible_party;
  END IF;

  SELECT car_id, customer_id, test_drive_km_start, test_drive_km_end
    INTO v_car_id, v_customer_id, v_km_start, v_km_end
    FROM test_drives
    WHERE id = p_test_drive_id
    FOR UPDATE;

  IF v_car_id IS NULL THEN
    RAISE EXCEPTION 'Test drive has no car assigned';
  END IF;

  v_km_for_service := COALESCE(v_km_end, v_km_start, 0);

  INSERT INTO test_drive_incidents (
    test_drive_id, dealership_id, car_id, reported_by,
    description, damage_zones, responsible_party
  ) VALUES (
    p_test_drive_id, v_dealership_id, v_car_id, v_user_id,
    p_description, p_damage_zones, p_responsible_party
  )
  RETURNING id INTO v_incident_id;

  INSERT INTO service_orders (
    dealership_id, car_id, customer_id, order_number,
    client_request, internal_notes,
    status, priority, km_at_reception, created_by
  ) VALUES (
    v_dealership_id, v_car_id, v_customer_id,
    'INC-' || to_char(now(), 'YYYYMMDD-HH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6),
    'Incident test-drive: ' || p_description,
    'Zone afectate: ' || COALESCE(p_damage_zones, 'nespecificate') || '. Generat automat din test-drive.',
    'scheduled', 'normal', v_km_for_service, v_user_id
  )
  RETURNING id INTO v_service_order_id;

  UPDATE test_drive_incidents
     SET service_order_id = v_service_order_id
   WHERE id = v_incident_id;

  UPDATE test_drives SET updated_at = NOW() WHERE id = p_test_drive_id;

  -- TD-INC-1: removed UPDATE cars SET status='in_compliance'. Car keeps
  -- whatever status it was in. The service_order created above tracks the
  -- repair; status is handled by the service module's own state machine.

  PERFORM log_activity(
    'incident', 'test_drive', p_test_drive_id,
    v_customer_id, v_car_id,
    'Incident raportat: ' || LEFT(p_description, 100),
    jsonb_build_object('incident_id', v_incident_id, 'service_order_id', v_service_order_id)
  );

  RETURN jsonb_build_object(
    'incident_id', v_incident_id,
    'service_order_id', v_service_order_id,
    'test_drive_id', p_test_drive_id
  );
END;
$function$;

-- ── 7. create_or_replace_test_drive (11-arg overload) ──────────────────────
-- Changes:
--  TD-AUTH-NULL: explicit guard.
--  TD-RACE-2: LIMIT 1 on v_existing SELECT.
--  TD-OVER-1: GET STACKED DIAGNOSTICS verifies the violated constraint name.
--
-- Note: the 10-arg overload (no p_customer_feedback) remains untouched here.
-- Slice 1b will drop it together with the change to derive p_dealership_id
-- from auth.uid() instead of trusting the caller (TD-S2 + TD-M1).

CREATE OR REPLACE FUNCTION public.create_or_replace_test_drive(
  p_dealership_id uuid,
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
  v_existing RECORD;
  v_new_id UUID;
  v_car_status TEXT;
  v_violated_constraint TEXT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'TD_UNAUTHENTICATED';
  END IF;

  -- Auth check: caller must belong to dealership
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = v_caller_id
      AND profiles.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  IF p_car_id IS NULL THEN
    RAISE EXCEPTION 'TD_CAR_REQUIRED';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM customers
    WHERE id = p_customer_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF p_assigned_agent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = p_assigned_agent_id
      AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'TD_FORBIDDEN';
  END IF;

  SELECT status INTO v_car_status
  FROM cars
  WHERE id = p_car_id AND dealership_id = p_dealership_id
  FOR UPDATE;

  IF v_car_status IS NULL THEN
    RAISE EXCEPTION 'TD_NOT_FOUND';
  END IF;

  IF v_car_status = 'sold' THEN
    RAISE EXCEPTION 'TD_CAR_SOLD';
  END IF;

  -- TD-RACE-2: LIMIT 1 — partial unique index
  -- ux_test_drives_one_active_per_car already prevents > 1 active row, but
  -- defense-in-depth keeps us safe if data drift ever happens.
  SELECT td.id, td.customer_id, td.status
  INTO v_existing
  FROM test_drives td
  WHERE td.dealership_id = p_dealership_id
    AND td.car_id = p_car_id
    AND td.status IN ('scheduled', 'in_progress')
  ORDER BY td.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_existing.id IS NOT NULL THEN
    IF NOT p_force_replace THEN
      RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
    END IF;

    UPDATE test_drives
    SET status = 'cancelled',
        notes = COALESCE(notes, '') || E'\n[Anulat automat — înlocuit cu test drive nou]',
        updated_at = NOW()
    WHERE id = v_existing.id;

    INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
    SELECT
      p_dealership_id,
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
      test_drive_km_start, notes, customer_feedback, status, created_by
    ) VALUES (
      p_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, p_notes, p_customer_feedback, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      -- TD-OVER-1: verify we caught the active-car index, not some unrelated
      -- future unique constraint. If it's the active-car index, surface the
      -- friendly error; otherwise re-raise the original so debugging is sane.
      GET STACKED DIAGNOSTICS v_violated_constraint = CONSTRAINT_NAME;
      IF v_violated_constraint = 'ux_test_drives_one_active_per_car' THEN
        RAISE EXCEPTION 'TD_ACTIVE_CAR_CONFLICT';
      ELSE
        RAISE;
      END IF;
  END;

  IF p_notes IS NOT NULL AND TRIM(p_notes) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_notes), 'note');
  END IF;

  IF p_customer_feedback IS NOT NULL AND TRIM(p_customer_feedback) <> '' THEN
    INSERT INTO test_drive_notes (test_drive_id, dealership_id, created_by, content, note_type)
    VALUES (v_new_id, p_dealership_id, v_caller_id, TRIM(p_customer_feedback), 'feedback');
  END IF;

  INSERT INTO activity_log (dealership_id, user_id, user_name, action_type, entity_type, entity_id, car_id, customer_id, description)
  SELECT
    p_dealership_id,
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

-- ── 8. test_drive_notes_update RLS ─────────────────────────────────────────
-- TD-M4: USING was missing dealership filter (only checked created_by =
-- auth.uid()). Now mirrors the WITH CHECK side. A user holding 2 sessions
-- in 2 tenants can no longer edit their own old-tenant notes from a new-
-- tenant context — the dealership_id filter blocks read+update.

DROP POLICY IF EXISTS test_drive_notes_update ON public.test_drive_notes;

CREATE POLICY test_drive_notes_update ON public.test_drive_notes
  FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_notes.dealership_id
      )
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_notes.dealership_id
      )
    )
    OR is_saas_admin(auth.uid())
  );

COMMIT;
