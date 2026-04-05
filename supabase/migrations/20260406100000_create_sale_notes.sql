-- Create sale_notes table (cloned from customer_notes pattern)
CREATE TABLE IF NOT EXISTS sale_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sale_notes_sale_id ON sale_notes(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_notes_dealership_id ON sale_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_sale_notes_created_by ON sale_notes(created_by);

-- Enable RLS
ALTER TABLE sale_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "sale_notes_select" ON sale_notes;
CREATE POLICY "sale_notes_select"
  ON sale_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate sale belongs to same dealership
DROP POLICY IF EXISTS "sale_notes_insert" ON sale_notes;
CREATE POLICY "sale_notes_insert"
  ON sale_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND sale_id IN (
      SELECT id FROM sales WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "sale_notes_update" ON sale_notes;
CREATE POLICY "sale_notes_update"
  ON sale_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "sale_notes_delete" ON sale_notes;
CREATE POLICY "sale_notes_delete"
  ON sale_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sale_notes_created_by_profiles_fkey') THEN
    ALTER TABLE sale_notes ADD CONSTRAINT sale_notes_created_by_profiles_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_sale_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sale_notes_updated_at ON sale_notes;
CREATE TRIGGER sale_notes_updated_at
  BEFORE UPDATE ON sale_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_sale_notes_updated_at();

-- Migrate existing notes from sales.notes field
INSERT INTO sale_notes (sale_id, content, created_by, dealership_id, created_at)
SELECT
  s.id,
  s.notes,
  COALESCE(s.agent_id, (
    SELECT ur.user_id FROM user_roles ur
    JOIN profiles p ON p.id = ur.user_id
    WHERE p.dealership_id = s.dealership_id AND ur.role = 'owner' LIMIT 1
  )),
  s.dealership_id,
  COALESCE(s.created_at, now())
FROM sales s
WHERE s.notes IS NOT NULL AND s.notes != '' AND s.deleted_at IS NULL;
