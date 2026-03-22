-- Migration: Cleanup task statuses, priorities, and types
-- Remove: in_progress status, urgent priority
-- Simplify task types: merge call/meeting/follow_up/test_drive into 'contact', remove inspection
-- Note: tasks table uses text columns with CHECK constraints (not enum types)

-- 1. Drop existing check constraints
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_priority_check;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_task_type_check;

-- 2. Migrate existing data
UPDATE public.tasks SET status = 'pending' WHERE status = 'in_progress';
UPDATE public.tasks SET priority = 'high' WHERE priority = 'urgent';
UPDATE public.tasks SET task_type = 'contact' WHERE task_type IN ('call', 'meeting', 'follow_up');
UPDATE public.tasks SET task_type = 'other' WHERE task_type IN ('test_drive', 'inspection', 'email', 'document_review');

-- 3. Update task templates
UPDATE public.task_templates SET task_type = 'contact' WHERE task_type IN ('call', 'meeting', 'follow_up');
UPDATE public.task_templates SET task_type = 'other' WHERE task_type IN ('test_drive', 'inspection', 'email', 'document_review');
UPDATE public.task_templates SET priority = 'high' WHERE priority = 'urgent';

-- 4. Recreate check constraints with new allowed values
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_status_check' AND conrelid = 'public.tasks'::regclass) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_check
      CHECK (status = ANY (ARRAY['pending', 'completed', 'overdue', 'cancelled']));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_priority_check' AND conrelid = 'public.tasks'::regclass) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT tasks_priority_check
      CHECK (priority = ANY (ARRAY['low', 'medium', 'high']));
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tasks_task_type_check' AND conrelid = 'public.tasks'::regclass) THEN
    ALTER TABLE public.tasks ADD CONSTRAINT tasks_task_type_check
      CHECK (task_type = ANY (ARRAY['contact', 'documentation', 'delivery', 'other']));
  END IF;
END $$;

-- 5. Recreate user_task_workload view without in_progress_tasks
DROP VIEW IF EXISTS public.user_task_workload;
CREATE OR REPLACE VIEW public.user_task_workload AS
SELECT
  p.id AS user_id,
  p.full_name,
  p.dealership_id,
  COUNT(*) FILTER (WHERE t.status = 'pending') AS pending_tasks,
  COUNT(*) FILTER (WHERE t.status = 'completed') AS completed_tasks,
  COUNT(*) FILTER (WHERE t.status = 'overdue') AS overdue_tasks,
  COUNT(*) FILTER (WHERE t.priority = 'high') AS high_priority_tasks
FROM public.profiles p
LEFT JOIN public.tasks t ON t.assigned_to = p.id
GROUP BY p.id, p.full_name, p.dealership_id;
