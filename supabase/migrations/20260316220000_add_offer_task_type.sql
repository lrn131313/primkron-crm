-- Add 'offer' to task_type CHECK constraint (was missing, UI already shows it)
DO $$
DECLARE
  _con_name TEXT;
BEGIN
  FOR _con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%task_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.tasks DROP CONSTRAINT %I', _con_name);
    RAISE NOTICE 'Dropped task_type CHECK: %', _con_name;
  END LOOP;
END $$;

DO $$
BEGIN
  ALTER TABLE public.tasks
    ADD CONSTRAINT tasks_task_type_check
    CHECK (task_type IN ('contact', 'documentation', 'delivery', 'offer', 'other'));
EXCEPTION WHEN duplicate_object THEN
  RAISE NOTICE 'tasks_task_type_check already exists';
END $$;
