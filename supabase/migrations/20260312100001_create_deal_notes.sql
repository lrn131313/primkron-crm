-- Create deal_notes table for pipeline deal notes
-- Pattern: mirrors customer_notes structure

CREATE TABLE IF NOT EXISTS public.deal_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id UUID NOT NULL REFERENCES public.sales_pipeline(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast lookup by deal
CREATE INDEX idx_deal_notes_deal_id ON public.deal_notes(deal_id);
CREATE INDEX idx_deal_notes_dealership_id ON public.deal_notes(dealership_id);

-- RLS
ALTER TABLE public.deal_notes ENABLE ROW LEVEL SECURITY;

-- Policy: users can read notes from their own dealership
CREATE POLICY "deal_notes_select" ON public.deal_notes
  FOR SELECT USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Policy: users can insert notes for their dealership
CREATE POLICY "deal_notes_insert" ON public.deal_notes
  FOR INSERT WITH CHECK (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
    AND created_by = auth.uid()
  );

-- Policy: users can update their own notes (within same dealership)
CREATE POLICY "deal_notes_update" ON public.deal_notes
  FOR UPDATE USING (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Policy: users can delete their own notes (within same dealership)
CREATE POLICY "deal_notes_delete" ON public.deal_notes
  FOR DELETE USING (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Auto-update updated_at via trigger (reuse existing function if available)
CREATE OR REPLACE FUNCTION public.update_deal_notes_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_deal_notes_updated_at
  BEFORE UPDATE ON public.deal_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_deal_notes_updated_at();

-- FK naming for Supabase JS client joins
COMMENT ON CONSTRAINT deal_notes_created_by_fkey ON public.deal_notes IS 'deal_notes_created_by_profiles_fkey';
