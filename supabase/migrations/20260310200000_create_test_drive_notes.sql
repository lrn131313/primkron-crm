-- Create test_drive_notes table (same pattern as car_notes/customer_notes, with note_type)
CREATE TABLE IF NOT EXISTS test_drive_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  note_type TEXT NOT NULL DEFAULT 'note' CHECK (note_type IN ('note', 'feedback')),
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_test_drive_notes_contract_id ON test_drive_notes(contract_id);
CREATE INDEX IF NOT EXISTS idx_test_drive_notes_dealership_id ON test_drive_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_test_drive_notes_created_by ON test_drive_notes(created_by);
CREATE INDEX IF NOT EXISTS idx_test_drive_notes_note_type ON test_drive_notes(note_type);

-- Enable RLS
ALTER TABLE test_drive_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "test_drive_notes_select" ON test_drive_notes;
CREATE POLICY "test_drive_notes_select"
  ON test_drive_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate contract belongs to same dealership
DROP POLICY IF EXISTS "test_drive_notes_insert" ON test_drive_notes;
CREATE POLICY "test_drive_notes_insert"
  ON test_drive_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND contract_id IN (
      SELECT id FROM contracts WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "test_drive_notes_update" ON test_drive_notes;
CREATE POLICY "test_drive_notes_update"
  ON test_drive_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "test_drive_notes_delete" ON test_drive_notes;
CREATE POLICY "test_drive_notes_delete"
  ON test_drive_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'test_drive_notes_created_by_profiles_fkey' AND conrelid = 'test_drive_notes'::regclass) THEN
    ALTER TABLE test_drive_notes
    ADD CONSTRAINT test_drive_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_test_drive_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS test_drive_notes_updated_at ON test_drive_notes;
CREATE TRIGGER test_drive_notes_updated_at
  BEFORE UPDATE ON test_drive_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_test_drive_notes_updated_at();

-- Migrate existing notes from contracts.notes field
INSERT INTO test_drive_notes (contract_id, note_type, content, created_by, dealership_id, created_at)
SELECT
  c.id,
  'note',
  c.notes,
  COALESCE(c.assigned_agent_id, (
    SELECT ur.user_id FROM user_roles ur
    JOIN profiles p ON p.id = ur.user_id
    WHERE p.dealership_id = c.dealership_id AND ur.role = 'owner' LIMIT 1
  )),
  c.dealership_id,
  COALESCE(c.updated_at, c.created_at, now())
FROM contracts c
WHERE c.document_type = 'test_drive'
  AND c.notes IS NOT NULL AND c.notes != '';

-- Migrate existing customer_feedback
INSERT INTO test_drive_notes (contract_id, note_type, content, created_by, dealership_id, created_at)
SELECT
  c.id,
  'feedback',
  c.customer_feedback,
  COALESCE(c.assigned_agent_id, (
    SELECT ur.user_id FROM user_roles ur
    JOIN profiles p ON p.id = ur.user_id
    WHERE p.dealership_id = c.dealership_id AND ur.role = 'owner' LIMIT 1
  )),
  c.dealership_id,
  COALESCE(c.updated_at, c.created_at, now())
FROM contracts c
WHERE c.document_type = 'test_drive'
  AND c.customer_feedback IS NOT NULL AND c.customer_feedback != '';
