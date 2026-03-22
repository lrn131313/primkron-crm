-- Create car_notes table (same pattern as customer_notes)
CREATE TABLE IF NOT EXISTS car_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_car_notes_car_id ON car_notes(car_id);
CREATE INDEX IF NOT EXISTS idx_car_notes_dealership_id ON car_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_car_notes_created_by ON car_notes(created_by);

-- Enable RLS
ALTER TABLE car_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "car_notes_select" ON car_notes;
CREATE POLICY "car_notes_select"
  ON car_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate car belongs to same dealership
DROP POLICY IF EXISTS "car_notes_insert" ON car_notes;
CREATE POLICY "car_notes_insert"
  ON car_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND car_id IN (
      SELECT id FROM cars WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "car_notes_update" ON car_notes;
CREATE POLICY "car_notes_update"
  ON car_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "car_notes_delete" ON car_notes;
CREATE POLICY "car_notes_delete"
  ON car_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'car_notes_created_by_profiles_fkey' AND conrelid = 'car_notes'::regclass) THEN
    ALTER TABLE car_notes
    ADD CONSTRAINT car_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_car_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS car_notes_updated_at ON car_notes;
CREATE TRIGGER car_notes_updated_at
  BEFORE UPDATE ON car_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_car_notes_updated_at();

-- Migrate existing notes from cars.notes field
INSERT INTO car_notes (car_id, content, created_by, dealership_id, created_at)
SELECT
  c.id,
  c.notes,
  COALESCE(c.added_by, (
    SELECT ur.user_id FROM user_roles ur
    JOIN profiles p ON p.id = ur.user_id
    WHERE p.dealership_id = c.dealership_id AND ur.role = 'owner' LIMIT 1
  )),
  c.dealership_id,
  COALESCE(c.created_at, now())
FROM cars c
WHERE c.notes IS NOT NULL AND c.notes != '' AND c.deleted_at IS NULL;
