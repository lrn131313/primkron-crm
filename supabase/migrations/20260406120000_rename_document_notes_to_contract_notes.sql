-- Rename document_notes → contract_notes (consistency: table follows entity name)
ALTER TABLE document_notes RENAME TO contract_notes;

-- Rename indexes
ALTER INDEX idx_document_notes_contract_id RENAME TO idx_contract_notes_contract_id;
ALTER INDEX idx_document_notes_dealership_id RENAME TO idx_contract_notes_dealership_id;
ALTER INDEX idx_document_notes_created_by RENAME TO idx_contract_notes_created_by;

-- Rename constraint
ALTER TABLE contract_notes RENAME CONSTRAINT document_notes_created_by_profiles_fkey TO contract_notes_created_by_profiles_fkey;

-- Rename trigger + function
DROP TRIGGER IF EXISTS document_notes_updated_at ON contract_notes;

CREATE OR REPLACE FUNCTION update_contract_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER contract_notes_updated_at
  BEFORE UPDATE ON contract_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_contract_notes_updated_at();

-- Drop old function
DROP FUNCTION IF EXISTS update_document_notes_updated_at();

-- Recreate RLS policies with new names
DROP POLICY IF EXISTS "document_notes_select" ON contract_notes;
CREATE POLICY "contract_notes_select"
  ON contract_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "document_notes_insert" ON contract_notes;
CREATE POLICY "contract_notes_insert"
  ON contract_notes FOR INSERT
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

DROP POLICY IF EXISTS "document_notes_update" ON contract_notes;
CREATE POLICY "contract_notes_update"
  ON contract_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "document_notes_delete" ON contract_notes;
CREATE POLICY "contract_notes_delete"
  ON contract_notes FOR DELETE
  USING (created_by = auth.uid());
