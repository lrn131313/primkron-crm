-- ============================================================================
-- Service notes: gate dealership_id in WITH CHECK on UPDATE (Slice 4)
--
-- The original `service_notes_update` policy (migration 20260311120000)
-- USING/WITH CHECK both gated only on `created_by = auth.uid()`. That
-- prevents users from editing notes that aren't theirs, but it does NOT
-- prevent a malicious own-note owner from mutating `dealership_id` to a
-- foreign tenant — the row stays "theirs" but appears to belong to the
-- victim dealership. RLS SELECT filters by dealership so the row goes
-- invisible to the original tenant.
--
-- Practical impact today is low (no UI exposes dealership_id mutation),
-- but this is defense-in-depth parity with Customer notes (CUST-N1/N2)
-- and Car notes. Closes SVC-N3.
-- ============================================================================

DROP POLICY IF EXISTS service_notes_update ON public.service_notes;

CREATE POLICY service_notes_update ON public.service_notes
  FOR UPDATE
  USING (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Same DELETE gate — disallow stealing a row from another dealership by
-- recreating it after the fact. The old policy was created_by-only; tighten.
DROP POLICY IF EXISTS service_notes_delete ON public.service_notes;

CREATE POLICY service_notes_delete ON public.service_notes
  FOR DELETE
  USING (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );
