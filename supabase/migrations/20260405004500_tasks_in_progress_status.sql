-- Re-add 'in_progress' to tasks status CHECK constraint
-- Was removed in 20260308100000 but spec requires it for detail page
ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_status_check
  CHECK (status IS NULL OR status = ANY (ARRAY['pending', 'in_progress', 'completed', 'overdue', 'cancelled']));
