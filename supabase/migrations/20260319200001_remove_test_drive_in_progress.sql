-- Remove unused 'in_progress' status from test_drives.
-- Agents go directly from 'scheduled' to 'completed' in practice.

-- Update any existing in_progress test drives to completed
UPDATE public.test_drives SET status = 'completed' WHERE status = 'in_progress';

-- Drop old constraint and create new one without in_progress
ALTER TABLE public.test_drives DROP CONSTRAINT IF EXISTS test_drives_status_check;
ALTER TABLE public.test_drives ADD CONSTRAINT test_drives_status_check
    CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show'));
