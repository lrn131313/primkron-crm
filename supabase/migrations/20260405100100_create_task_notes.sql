-- Create task_notes table (same pattern as car_notes / customer_notes)
CREATE TABLE IF NOT EXISTS task_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_task_notes_task_id ON task_notes(task_id);
CREATE INDEX IF NOT EXISTS idx_task_notes_dealership_id ON task_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_task_notes_created_by ON task_notes(created_by);

-- Enable RLS
ALTER TABLE task_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "task_notes_select" ON task_notes;
CREATE POLICY "task_notes_select"
  ON task_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate task belongs to same dealership
DROP POLICY IF EXISTS "task_notes_insert" ON task_notes;
CREATE POLICY "task_notes_insert"
  ON task_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND task_id IN (
      SELECT id FROM tasks WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "task_notes_update" ON task_notes;
CREATE POLICY "task_notes_update"
  ON task_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "task_notes_delete" ON task_notes;
CREATE POLICY "task_notes_delete"
  ON task_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'task_notes_created_by_profiles_fkey' AND conrelid = 'task_notes'::regclass) THEN
    ALTER TABLE task_notes
    ADD CONSTRAINT task_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_task_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS task_notes_updated_at ON task_notes;
CREATE TRIGGER task_notes_updated_at
  BEFORE UPDATE ON task_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_task_notes_updated_at();
