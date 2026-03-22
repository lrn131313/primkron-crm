-- Fix task_type CHECK constraint to match frontend TASK_TYPES
-- Frontend allows: call, email, meeting, follow_up, test_drive, documentation, delivery, inspection, other
-- DB only allowed: call, email, meeting, follow_up, document_review, other
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_task_type_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_task_type_check
  CHECK (task_type IN ('call', 'email', 'meeting', 'follow_up', 'test_drive', 'documentation', 'delivery', 'inspection', 'document_review', 'other'));

-- Fix priority CHECK constraint to include 'urgent'
-- Frontend allows: low, medium, high, urgent
-- DB only allowed: low, medium, high
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_priority_check;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_priority_check
  CHECK (priority IN ('low', 'medium', 'high', 'urgent'));

-- Add 'overdue' is already in status constraint, verify it stays
-- DB already has: pending, in_progress, completed, overdue, cancelled - this is correct
