-- Create document_notes table (cloned from sale_notes pattern)
-- "documents" in this CRM = contracts table
CREATE TABLE IF NOT EXISTS document_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_document_notes_contract_id ON document_notes(contract_id);
CREATE INDEX IF NOT EXISTS idx_document_notes_dealership_id ON document_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_document_notes_created_by ON document_notes(created_by);

-- Enable RLS
ALTER TABLE document_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "document_notes_select" ON document_notes;
CREATE POLICY "document_notes_select"
  ON document_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate contract belongs to same dealership
DROP POLICY IF EXISTS "document_notes_insert" ON document_notes;
CREATE POLICY "document_notes_insert"
  ON document_notes FOR INSERT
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
DROP POLICY IF EXISTS "document_notes_update" ON document_notes;
CREATE POLICY "document_notes_update"
  ON document_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "document_notes_delete" ON document_notes;
CREATE POLICY "document_notes_delete"
  ON document_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'document_notes_created_by_profiles_fkey') THEN
    ALTER TABLE document_notes ADD CONSTRAINT document_notes_created_by_profiles_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_document_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS document_notes_updated_at ON document_notes;
CREATE TRIGGER document_notes_updated_at
  BEFORE UPDATE ON document_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_document_notes_updated_at();
