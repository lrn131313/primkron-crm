-- ============================================================
-- Migration: Add document_series table for sequential numbering
-- ============================================================

-- Create document_series table
CREATE TABLE IF NOT EXISTS public.document_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (document_type IN ('antecontract', 'contract', 'factura', 'chitanta', 'proces_verbal')),
  prefix TEXT NOT NULL DEFAULT '',
  next_number INTEGER NOT NULL DEFAULT 1 CHECK (next_number > 0),
  padding INTEGER NOT NULL DEFAULT 6 CHECK (padding BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (dealership_id, document_type)
);

-- Index for fast lookup
CREATE INDEX IF NOT EXISTS idx_document_series_dealership
  ON public.document_series(dealership_id);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION public.handle_document_series_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER set_document_series_updated_at
  BEFORE UPDATE ON public.document_series
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_document_series_updated_at();

-- Auto-create default series when a dealership is created
CREATE OR REPLACE FUNCTION public.create_default_document_series()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
  VALUES
    (NEW.id, 'antecontract', 'AC', 1, 6),
    (NEW.id, 'contract', 'C', 1, 6),
    (NEW.id, 'factura', 'F', 1, 6),
    (NEW.id, 'chitanta', 'CH', 1, 6),
    (NEW.id, 'proces_verbal', 'PV', 1, 6);
  RETURN NEW;
END;
$$;

CREATE TRIGGER create_dealership_document_series
  AFTER INSERT ON public.dealerships
  FOR EACH ROW
  EXECUTE FUNCTION public.create_default_document_series();

-- Enable RLS
ALTER TABLE public.document_series ENABLE ROW LEVEL SECURITY;

-- RLS: Members can view their dealership's series
CREATE POLICY "Members can view document series"
  ON public.document_series
  FOR SELECT
  USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- RLS: Only owner/saas_admin can update series
CREATE POLICY "Owners can update document series"
  ON public.document_series
  FOR UPDATE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.id = auth.uid() AND ur.role IN ('owner', 'saas_admin')
    )
  )
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.id = auth.uid() AND ur.role IN ('owner', 'saas_admin')
    )
  );

-- Seed default series for all existing dealerships
INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
SELECT d.id, dt.document_type, dt.prefix, 1, 6
FROM public.dealerships d
CROSS JOIN (
  VALUES
    ('antecontract', 'AC'),
    ('contract', 'C'),
    ('factura', 'F'),
    ('chitanta', 'CH'),
    ('proces_verbal', 'PV')
) AS dt(document_type, prefix)
ON CONFLICT (dealership_id, document_type) DO NOTHING;
