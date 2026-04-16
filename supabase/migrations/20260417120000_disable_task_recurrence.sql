-- Disable task recurrence: UI removed in c71e33c, but DB trigger still armed.
-- Legacy rows with recurrence_type <> 'none' would spawn duplicates on completion
-- with no in-product way to opt out.

UPDATE public.tasks
SET recurrence_type = 'none',
    recurrence_interval = NULL,
    recurrence_end_date = NULL
WHERE recurrence_type IS NOT NULL AND recurrence_type <> 'none';

DROP TRIGGER IF EXISTS trigger_create_next_recurring_task ON public.tasks;
DROP FUNCTION IF EXISTS public.create_next_recurring_task() CASCADE;
