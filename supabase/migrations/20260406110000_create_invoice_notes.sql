-- Create invoice_notes table (cloned from sale_notes pattern)
CREATE TABLE IF NOT EXISTS invoice_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_invoice_notes_invoice_id ON invoice_notes(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_notes_dealership_id ON invoice_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_invoice_notes_created_by ON invoice_notes(created_by);

-- Enable RLS
ALTER TABLE invoice_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "invoice_notes_select" ON invoice_notes;
CREATE POLICY "invoice_notes_select"
  ON invoice_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate invoice belongs to same dealership
DROP POLICY IF EXISTS "invoice_notes_insert" ON invoice_notes;
CREATE POLICY "invoice_notes_insert"
  ON invoice_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND invoice_id IN (
      SELECT id FROM invoices WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "invoice_notes_update" ON invoice_notes;
CREATE POLICY "invoice_notes_update"
  ON invoice_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "invoice_notes_delete" ON invoice_notes;
CREATE POLICY "invoice_notes_delete"
  ON invoice_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_notes_created_by_profiles_fkey') THEN
    ALTER TABLE invoice_notes ADD CONSTRAINT invoice_notes_created_by_profiles_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_invoice_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS invoice_notes_updated_at ON invoice_notes;
CREATE TRIGGER invoice_notes_updated_at
  BEFORE UPDATE ON invoice_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_invoice_notes_updated_at();
