-- Test Drive — RLS style consistency (Slice 7)
--
-- Goal: rewrite every policy on test_drives, test_drive_notes, test_drive_incidents
-- from the legacy `dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())`
-- form to the canonical scalar `dealership_id = (SELECT ...)` shape, mirroring
-- customer_documents / service_documents (canonical references).
--
-- Why: scalar form is the single-row guarantee Postgres needs to plan a hash/index
-- lookup instead of an IN-list semi-join. With IN(...) the planner can't always
-- prove uniqueness even when the subquery returns one row, and the resulting plans
-- mix nested-loop subplans into every read. Functionally the two forms are
-- equivalent for a single-tenant user (profiles.dealership_id is a single value),
-- but Postgres only optimises the equality form well.
--
-- INV-54 (DEFINER RPCs filter by dealership_id) is unaffected — these are RLS
-- policies on the underlying tables; they continue to gate INVOKER reads/writes.
-- INV-61 (dealership_id immutability via BEFORE UPDATE trigger) also unaffected.

BEGIN;

-- =====================================================================
-- test_drives
-- =====================================================================

DROP POLICY IF EXISTS test_drives_select ON public.test_drives;
CREATE POLICY test_drives_select ON public.test_drives
  FOR SELECT
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drives.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS test_drives_insert ON public.test_drives;
CREATE POLICY test_drives_insert ON public.test_drives
  FOR INSERT
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drives.dealership_id)
      AND (created_by = auth.uid() OR created_by IS NULL)
    )
    OR public.is_saas_admin(auth.uid())
  );

-- update + delete keep the original ownership predicate
-- (is_owner_or_admin OR assigned_agent_id = auth.uid() OR created_by = auth.uid())
DROP POLICY IF EXISTS test_drives_update ON public.test_drives;
CREATE POLICY test_drives_update ON public.test_drives
  FOR UPDATE
  USING (
    dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    AND (
      public.is_owner_or_admin()
      OR assigned_agent_id = auth.uid()
      OR created_by = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS test_drives_delete ON public.test_drives;
CREATE POLICY test_drives_delete ON public.test_drives
  FOR DELETE
  USING (
    dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    AND (
      public.is_owner_or_admin()
      OR assigned_agent_id = auth.uid()
      OR created_by = auth.uid()
    )
  );

-- =====================================================================
-- test_drive_notes
-- =====================================================================

DROP POLICY IF EXISTS test_drive_notes_select ON public.test_drive_notes;
CREATE POLICY test_drive_notes_select ON public.test_drive_notes
  FOR SELECT
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_notes.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS test_drive_notes_insert ON public.test_drive_notes;
CREATE POLICY test_drive_notes_insert ON public.test_drive_notes
  FOR INSERT
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_notes.dealership_id)
      AND created_by = auth.uid()
      AND test_drive_id IN (
        SELECT td.id FROM public.test_drives td
        WHERE td.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS test_drive_notes_update ON public.test_drive_notes;
CREATE POLICY test_drive_notes_update ON public.test_drive_notes
  FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_notes.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_notes.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS test_drive_notes_delete ON public.test_drive_notes;
CREATE POLICY test_drive_notes_delete ON public.test_drive_notes
  FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_notes.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

-- =====================================================================
-- test_drive_incidents
-- =====================================================================

DROP POLICY IF EXISTS "Users can view incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can view incidents in their dealership" ON public.test_drive_incidents
  FOR SELECT
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_incidents.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can insert incidents in their dealership" ON public.test_drive_incidents
  FOR INSERT
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND test_drive_id IN (
        SELECT td.id FROM public.test_drives td
        WHERE td.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND (
        car_id IS NULL OR car_id IN (
          SELECT c.id FROM public.cars c
          WHERE c.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        )
      )
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_incidents.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can update incidents in their dealership" ON public.test_drive_incidents
  FOR UPDATE
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_incidents.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND test_drive_id IN (
        SELECT td.id FROM public.test_drives td
        WHERE td.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND (
        car_id IS NULL OR car_id IN (
          SELECT c.id FROM public.cars c
          WHERE c.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        )
      )
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_incidents.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can delete incidents in their dealership" ON public.test_drive_incidents
  FOR DELETE
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = test_drive_incidents.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

COMMIT;
