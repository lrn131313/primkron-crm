-- =============================================================================
-- Fix test_drive_notes: make contract_id nullable (new notes use test_drive_id)
-- and update RLS INSERT policy to validate test_drive_id instead of contract_id
-- =============================================================================

-- 1. Make contract_id nullable — new notes reference test_drive_id, not contract_id
ALTER TABLE public.test_drive_notes
  ALTER COLUMN contract_id DROP NOT NULL;

-- 2. Update INSERT policy to validate test_drive_id instead of contract_id
DROP POLICY IF EXISTS "test_drive_notes_insert" ON public.test_drive_notes;
CREATE POLICY "test_drive_notes_insert"
  ON public.test_drive_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND (
      -- New path: validate via test_drive_id
      test_drive_id IN (
        SELECT id FROM public.test_drives WHERE dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
      OR
      -- Legacy path: validate via contract_id (for old data)
      contract_id IN (
        SELECT id FROM contracts WHERE dealership_id IN (
          SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
        )
      )
    )
  );
