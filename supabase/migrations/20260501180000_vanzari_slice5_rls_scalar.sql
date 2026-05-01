-- Vanzari (Sales) audit — Slice 5 (RLS scalar form rewrite)
--
-- Closes:
--   V-S9  MED — 12 RLS policies on sales / sale_notes / sale_payments use the
--               `dealership_id IN (SELECT p.dealership_id ...)` pattern. Tests
--               on Customer + Test Drive showed that Postgres skips index
--               usage and runs full scans on this shape; the scalar form
--               `dealership_id = (SELECT p.dealership_id ...)` lets the
--               planner use the dealership_id index. Mirrors TD-S6 fix.
--   V-S10 MED — sale_notes_insert WITH CHECK currently lets a note's
--               dealership_id diverge from the underlying sale's
--               dealership_id (each gate runs independently). Tighten the
--               sale_id existence check to require sales.dealership_id =
--               sale_notes.dealership_id, so a cross-tenant insert with
--               profile.dealership_id matching either side cannot slip
--               through.
--
-- Policy bodies preserved 1:1 from `pg_policy` snapshot 2026-05-01 except for
-- the IN→= rewrite and the V-S10 cross-table tightening.

BEGIN;

-- =====================================================================
-- sales (5 policies)
-- =====================================================================

DROP POLICY IF EXISTS sales_select ON public.sales;
CREATE POLICY sales_select ON public.sales
  FOR SELECT
  TO authenticated
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND ((agent_id = auth.uid()) OR public.can_manage_users(auth.uid()))
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sales_insert ON public.sales;
CREATE POLICY sales_insert ON public.sales
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sales_update_admin ON public.sales;
CREATE POLICY sales_update_admin ON public.sales
  FOR UPDATE
  TO authenticated
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sales_update_agent ON public.sales;
CREATE POLICY sales_update_agent ON public.sales
  FOR UPDATE
  TO authenticated
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND (agent_id = auth.uid())
      AND NOT public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND (agent_id = auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sales_delete ON public.sales;
CREATE POLICY sales_delete ON public.sales
  FOR DELETE
  TO authenticated
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  );

-- =====================================================================
-- sale_notes (4 policies — sale_notes_delete unchanged: only created_by check)
-- =====================================================================

DROP POLICY IF EXISTS sale_notes_select ON public.sale_notes;
CREATE POLICY sale_notes_select ON public.sale_notes
  FOR SELECT
  TO authenticated
  USING (
    dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS sale_notes_insert ON public.sale_notes;
CREATE POLICY sale_notes_insert ON public.sale_notes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    AND created_by = auth.uid()
    -- V-S10 — tighten: sale must belong to the SAME dealership the note is
    -- being inserted into. Previously the two gates ran independently and a
    -- note could land in a "wrong" dealership row even with a matching
    -- profile if the user belonged to multiple tenants.
    AND EXISTS (
      SELECT 1 FROM public.sales s
       WHERE s.id = sale_notes.sale_id
         AND s.dealership_id = sale_notes.dealership_id
    )
  );

DROP POLICY IF EXISTS sale_notes_update ON public.sale_notes;
CREATE POLICY sale_notes_update ON public.sale_notes
  FOR UPDATE
  TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- sale_notes_delete unchanged — author-only gate is already scalar.

-- =====================================================================
-- sale_payments (4 policies)
-- =====================================================================

DROP POLICY IF EXISTS sale_payments_select ON public.sale_payments;
CREATE POLICY sale_payments_select ON public.sale_payments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales s
       WHERE s.id = sale_payments.sale_id
         AND s.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
         AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
         AND ((s.agent_id = auth.uid()) OR public.can_manage_users(auth.uid()))
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sale_payments_insert ON public.sale_payments;
CREATE POLICY sale_payments_insert ON public.sale_payments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
         WHERE s.id = sale_payments.sale_id
           AND s.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
           AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sale_payments_update ON public.sale_payments;
CREATE POLICY sale_payments_update ON public.sale_payments
  FOR UPDATE
  TO authenticated
  USING (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
         WHERE s.id = sale_payments.sale_id
           AND s.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
           AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR public.is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS sale_payments_delete ON public.sale_payments;
CREATE POLICY sale_payments_delete ON public.sale_payments
  FOR DELETE
  TO authenticated
  USING (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
         WHERE s.id = sale_payments.sale_id
           AND s.dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
           AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR public.is_saas_admin(auth.uid())
  );

COMMIT;
