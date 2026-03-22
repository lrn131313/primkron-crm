-- Task dependencies (blocking/sequencing)
CREATE TABLE IF NOT EXISTS public.task_dependencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  depends_on_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT task_dependencies_unique UNIQUE (task_id, depends_on_id),
  CONSTRAINT task_dependencies_no_self CHECK (task_id != depends_on_id)
);

CREATE INDEX idx_task_deps_task ON public.task_dependencies(task_id);
CREATE INDEX idx_task_deps_depends ON public.task_dependencies(depends_on_id);

ALTER TABLE public.task_dependencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view dependencies in their dealership"
  ON public.task_dependencies FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can manage dependencies in their dealership"
  ON public.task_dependencies FOR INSERT
  WITH CHECK (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can delete dependencies in their dealership"
  ON public.task_dependencies FOR DELETE
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

-- Function to check for circular dependencies
CREATE OR REPLACE FUNCTION public.check_circular_dependency()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  is_circular BOOLEAN;
BEGIN
  -- Check if depends_on_id eventually depends on task_id (would create a cycle)
  WITH RECURSIVE dep_chain AS (
    SELECT depends_on_id AS task, 1 AS depth
    FROM public.task_dependencies
    WHERE task_id = NEW.depends_on_id
    UNION ALL
    SELECT d.depends_on_id, dc.depth + 1
    FROM public.task_dependencies d
    JOIN dep_chain dc ON d.task_id = dc.task
    WHERE dc.depth < 10  -- Max chain depth to prevent infinite loop
  )
  SELECT EXISTS (SELECT 1 FROM dep_chain WHERE task = NEW.task_id) INTO is_circular;

  IF is_circular THEN
    RAISE EXCEPTION 'Dependență circulară detectată! Task-ul nu poate depinde de el însuși, nici direct nici indirect.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_check_circular_dependency ON public.task_dependencies;
CREATE TRIGGER trigger_check_circular_dependency
  BEFORE INSERT ON public.task_dependencies
  FOR EACH ROW
  EXECUTE FUNCTION public.check_circular_dependency();
