-- Task templates
CREATE TABLE IF NOT EXISTS public.task_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  task_type TEXT,
  priority TEXT DEFAULT 'medium',
  recurrence_type TEXT DEFAULT 'none',
  recurrence_interval INTEGER DEFAULT 1,
  is_shared BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_task_templates_dealership ON public.task_templates(dealership_id);

ALTER TABLE public.task_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view templates in their dealership"
  ON public.task_templates FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can create templates in their dealership"
  ON public.task_templates FOR INSERT
  WITH CHECK (
    created_by = auth.uid() AND
    dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Users can update their own templates"
  ON public.task_templates FOR UPDATE
  USING (created_by = auth.uid());

CREATE POLICY "Users can delete their own templates"
  ON public.task_templates FOR DELETE
  USING (created_by = auth.uid());

CREATE TRIGGER update_task_templates_updated_at
  BEFORE UPDATE ON public.task_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
