-- Create customer_notes table
CREATE TABLE IF NOT EXISTS customer_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_customer_notes_customer_id ON customer_notes(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_notes_dealership_id ON customer_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_customer_notes_created_by ON customer_notes(created_by);

-- Enable RLS
ALTER TABLE customer_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "customer_notes_select" ON customer_notes;
CREATE POLICY "customer_notes_select"
  ON customer_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate customer belongs to same dealership
DROP POLICY IF EXISTS "customer_notes_insert" ON customer_notes;
CREATE POLICY "customer_notes_insert"
  ON customer_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND customer_id IN (
      SELECT id FROM customers WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes, prevent cross-dealership moves
DROP POLICY IF EXISTS "customer_notes_update" ON customer_notes;
CREATE POLICY "customer_notes_update"
  ON customer_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "customer_notes_delete" ON customer_notes;
CREATE POLICY "customer_notes_delete"
  ON customer_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join (profiles.id = auth.users.id)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_notes_created_by_profiles_fkey') THEN
    ALTER TABLE customer_notes ADD CONSTRAINT customer_notes_created_by_profiles_fkey FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_customer_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS customer_notes_updated_at ON customer_notes;
CREATE TRIGGER customer_notes_updated_at
  BEFORE UPDATE ON customer_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_customer_notes_updated_at();

-- Migrate existing observations from customers.notes
INSERT INTO customer_notes (customer_id, content, created_by, dealership_id, created_at)
SELECT
  c.id,
  c.notes,
  COALESCE(c.added_by::uuid, (
    SELECT ur.user_id FROM user_roles ur
    JOIN profiles p ON p.id = ur.user_id
    WHERE p.dealership_id = c.dealership_id AND ur.role = 'owner' LIMIT 1
  )),
  c.dealership_id,
  COALESCE(c.created_at, now())
FROM customers c
WHERE c.notes IS NOT NULL AND c.notes != '';
