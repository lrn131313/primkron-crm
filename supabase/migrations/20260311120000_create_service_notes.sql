-- Service Notes table (like customer_notes but for service orders)
CREATE TABLE IF NOT EXISTS public.service_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_notes_service_order_id ON public.service_notes(service_order_id);
CREATE INDEX IF NOT EXISTS idx_service_notes_dealership_id ON public.service_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_service_notes_created_by ON public.service_notes(created_by);

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_notes_created_by_profiles_fkey' AND conrelid = 'public.service_notes'::regclass) THEN
    ALTER TABLE public.service_notes ADD CONSTRAINT service_notes_created_by_profiles_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
  END IF;
END $$;

ALTER TABLE public.service_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS service_notes_select ON public.service_notes;
CREATE POLICY service_notes_select ON public.service_notes FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS service_notes_insert ON public.service_notes;
CREATE POLICY service_notes_insert ON public.service_notes FOR INSERT
  WITH CHECK (created_by = auth.uid() AND dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS service_notes_update ON public.service_notes;
CREATE POLICY service_notes_update ON public.service_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS service_notes_delete ON public.service_notes;
CREATE POLICY service_notes_delete ON public.service_notes FOR DELETE
  USING (created_by = auth.uid());

CREATE OR REPLACE TRIGGER service_notes_updated_at
  BEFORE UPDATE ON public.service_notes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Migrate existing internal_notes
INSERT INTO public.service_notes (service_order_id, content, created_by, dealership_id, created_at)
SELECT so.id, so.internal_notes, so.created_by, so.dealership_id, so.created_at
FROM public.service_orders so
WHERE so.internal_notes IS NOT NULL AND so.internal_notes != '';
