-- Add 'incident' to test_drives status CHECK constraint
-- Note: in_progress was deliberately removed (agents go scheduled -> completed directly)
ALTER TABLE test_drives DROP CONSTRAINT IF EXISTS test_drives_status_check;
ALTER TABLE test_drives ADD CONSTRAINT test_drives_status_check
  CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show', 'incident'));

-- Add fuel level columns
ALTER TABLE test_drives ADD COLUMN IF NOT EXISTS fuel_level_start text;
ALTER TABLE test_drives ADD COLUMN IF NOT EXISTS fuel_level_end text;
