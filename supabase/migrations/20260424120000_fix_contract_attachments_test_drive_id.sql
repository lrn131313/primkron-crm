-- =============================================================================
-- Fix contract_attachments: allow rows tied to a test_drive (not a contract)
-- New test drives live in `test_drives` table; uploads from TD detail page
-- were failing FK on contract_id → contracts(id) because TD.id is not a
-- contracts.id. Mirror the pattern from `test_drive_notes` migration
-- (20260315130000): add nullable test_drive_id FK + relax contract_id NOT NULL
-- + update INSERT RLS to validate either path.
-- =============================================================================

-- 1. Add test_drive_id column (nullable, FK cascade on test_drive delete)
ALTER TABLE public.contract_attachments
  ADD COLUMN IF NOT EXISTS test_drive_id uuid
    REFERENCES public.test_drives(id) ON DELETE CASCADE;

-- 2. Make contract_id nullable — new uploads reference test_drive_id
ALTER TABLE public.contract_attachments
  ALTER COLUMN contract_id DROP NOT NULL;

-- 3. Ensure exactly one of contract_id / test_drive_id is set
ALTER TABLE public.contract_attachments
  DROP CONSTRAINT IF EXISTS contract_attachments_parent_xor;
ALTER TABLE public.contract_attachments
  ADD CONSTRAINT contract_attachments_parent_xor
    CHECK ((contract_id IS NOT NULL) <> (test_drive_id IS NOT NULL));

-- 4. Index on test_drive_id for fast lookups from TD detail
CREATE INDEX IF NOT EXISTS idx_contract_attachments_test_drive_id
  ON public.contract_attachments(test_drive_id);

-- 5. Update INSERT policy — validate via either contract_id (legacy) or test_drive_id (new)
-- Drop both possible prior policy names so this migration is idempotent.
DROP POLICY IF EXISTS "Users can insert attachments for their dealership"
  ON public.contract_attachments;
DROP POLICY IF EXISTS "Users can insert attachments for contracts or test drives"
  ON public.contract_attachments;
CREATE POLICY "Users can insert attachments for their dealership"
  ON public.contract_attachments FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    AND (
      -- Legacy path: contract
      contract_id IN (
        SELECT id FROM public.contracts
        WHERE dealership_id = contract_attachments.dealership_id
      )
      OR
      -- New path: test drive
      test_drive_id IN (
        SELECT id FROM public.test_drives
        WHERE dealership_id = contract_attachments.dealership_id
      )
    )
  );
