-- ============================================================================
-- Test Drive Slice 1b — Breaking schema + RLS + INV-61 (audit 2026-05-01)
-- ============================================================================
--
-- Closes 4 HIGH-severity findings. Breaking changes coordinated with
-- accompanying React update to `useTestDriveMutations.ts` in same commit.
--
--  TD-S2 [HIGH]   `create_or_replace_test_drive` no longer takes
--                 `p_dealership_id` as caller-supplied parameter.
--                 Derived from `auth.uid() → profiles.dealership_id`
--                 (matches every other TD RPC pattern). Both overloads
--                 (10-arg + 11-arg) DROPPED, replaced by single 10-arg
--                 overload deriving server-side.
--
--  TD-M1 [HIGH]   BEFORE UPDATE trigger on `test_drives` blocks
--                 mutation of `dealership_id` from authenticated
--                 sessions (INV-61 pattern). Trigger is SECURITY
--                 INVOKER — must NOT be DEFINER, otherwise current_user
--                 check is masked. Mirrors customers/profiles/sales_pipeline.
--
--  TD-M2 [HIGH]   `test_drive_incidents` UPDATE policy now has
--                 WITH CHECK (was only USING). Caller can no longer
--                 mutate dealership_id, test_drive_id, car_id of an
--                 existing incident row to a value it doesn't own.
--
--  TD-M3 [HIGH]   `test_drive_incidents` INSERT and UPDATE policies
--                 now validate `test_drive_id` and `car_id` belong
--                 to the caller's dealership (not just the row's
--                 declared `dealership_id`). Previously a forged
--                 cross-tenant `test_drive_id` would be accepted.
-- ============================================================================

BEGIN;

-- ── 1. INV-61: BEFORE UPDATE trigger blocking dealership_id mutation ───────
--
-- SECURITY INVOKER (not DEFINER) per INV-61 — running as DEFINER would
-- mask the auth.uid() / current_user check. Triggers fire as the executing
-- session's role.

CREATE OR REPLACE FUNCTION public._test_drives_block_dealership_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.dealership_id IS DISTINCT FROM NEW.dealership_id THEN
    RAISE EXCEPTION 'test_drives.dealership_id is immutable';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS test_drives_block_dealership_change ON public.test_drives;

CREATE TRIGGER test_drives_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.test_drives
  FOR EACH ROW
  EXECUTE FUNCTION public._test_drives_block_dealership_change();

-- ── 2. test_drive_incidents — INSERT + UPDATE with FK ownership ────────────

DROP POLICY IF EXISTS "Users can insert incidents in their dealership" ON public.test_drive_incidents;
DROP POLICY IF EXISTS "Users can update incidents in their dealership" ON public.test_drive_incidents;

CREATE POLICY "Users can insert incidents in their dealership" ON public.test_drive_incidents
  FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND test_drive_id IN (
        SELECT td.id FROM test_drives td
        WHERE td.dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
      AND car_id IN (
        SELECT c.id FROM cars c
        WHERE c.dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_incidents.dealership_id
      )
    )
    OR is_saas_admin(auth.uid())
  );

CREATE POLICY "Users can update incidents in their dealership" ON public.test_drive_incidents
  FOR UPDATE
  USING (
    (
      dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_incidents.dealership_id
      )
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
      AND test_drive_id IN (
        SELECT td.id FROM test_drives td
        WHERE td.dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
      AND car_id IN (
        SELECT c.id FROM cars c
        WHERE c.dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
      AND (
        SELECT d.is_active FROM dealerships d WHERE d.id = test_drive_incidents.dealership_id
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ── 3. Drop both old create_or_replace_test_drive overloads ────────────────

DROP FUNCTION IF EXISTS public.create_or_replace_test_drive(
  uuid, uuid, uuid, uuid, timestamptz, text, integer, integer, text, boolean
);
DROP FUNCTION IF EXISTS public.create_or_replace_test_drive(
  uuid, uuid, uuid, uuid, timestamptz, text, integer, integer, text, boolean, text
);

-- ── 4. Single new overload: server-derived dealership_id ───────────────────

CREATE FUNCTION public.create_or_replace_test_drive(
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

  -- INV-54: derive dealership from caller's profile, not caller-supplied.
  -- This eliminates the "trusted parameter" anti-pattern that was the
  -- root of TD-S2 — caller can no longer claim to act for a dealership
  -- they happen to belong to via any means other than profiles.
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

  -- TD-RACE-2: LIMIT 1 — defense-in-depth (partial unique index already
  -- prevents > 1 active row in practice).
  SELECT td.id, td.customer_id, td.status
  INTO v_existing
  FROM test_drives td
  WHERE td.dealership_id = v_dealership_id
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
      test_drive_km_start, notes, customer_feedback, status, created_by
    ) VALUES (
      v_dealership_id, p_customer_id, p_car_id, p_assigned_agent_id,
      p_test_drive_date, p_test_drive_route, p_test_drive_duration,
      p_test_drive_km_start, p_notes, p_customer_feedback, 'scheduled', v_caller_id
    )
    RETURNING id INTO v_new_id;
  EXCEPTION
    WHEN unique_violation THEN
      -- TD-OVER-1: verify we caught the active-car index, not some unrelated
      -- future unique constraint.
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

GRANT EXECUTE ON FUNCTION public.create_or_replace_test_drive(
  uuid, uuid, uuid, timestamptz, text, integer, integer, text, boolean, text
) TO authenticated;

COMMIT;
