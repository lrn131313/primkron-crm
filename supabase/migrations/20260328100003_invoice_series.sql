-- ============================================================
-- Migration: Invoice numbering series — atomic sequential numbering
-- Romanian fiscal law requires gap-free invoice numbering within
-- a declared ANAF series. Each dealership declares their series.
-- ============================================================

-- Invoice series table
CREATE TABLE IF NOT EXISTS public.invoice_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  prefix TEXT NOT NULL,              -- e.g., 'PRM', 'FV', 'AVS'
  description TEXT,                  -- e.g., 'Serie facturi standard'
  current_number INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  declared_at DATE,                  -- when declared at ANAF
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(dealership_id, prefix)
);

-- Index for fast lookup
CREATE INDEX IF NOT EXISTS idx_invoice_series_dealership
  ON public.invoice_series(dealership_id);

-- Auto-update updated_at
CREATE TRIGGER trg_invoice_series_updated_at
  BEFORE UPDATE ON public.invoice_series
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.invoice_series ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoice_series_select" ON public.invoice_series
  FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "invoice_series_insert" ON public.invoice_series
  FOR INSERT
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

CREATE POLICY "invoice_series_update" ON public.invoice_series
  FOR UPDATE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

CREATE POLICY "invoice_series_delete" ON public.invoice_series
  FOR DELETE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- ============================================================
-- RPC: Atomically get next invoice number
-- Uses UPDATE ... RETURNING for row-level lock + atomic increment
-- Format: PREFIX-YYYY-NNNN (e.g., PRM-2026-0001)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_next_invoice_number(p_series_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_next_number INTEGER;
  v_dealership_id UUID;
BEGIN
  -- Lock the row and increment atomically
  UPDATE public.invoice_series
  SET current_number = current_number + 1,
      updated_at = now()
  WHERE id = p_series_id
    AND is_active = true
  RETURNING prefix, current_number, dealership_id
  INTO v_prefix, v_next_number, v_dealership_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice series not found or inactive';
  END IF;

  -- Verify caller belongs to the same dealership
  IF v_dealership_id != public.get_user_dealership_id(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: invoice series belongs to another dealership';
  END IF;

  -- Format: PREFIX-YYYY-NNNN (e.g., PRM-2026-0001)
  RETURN v_prefix || '-' || EXTRACT(YEAR FROM now())::TEXT || '-' || LPAD(v_next_number::TEXT, 4, '0');
END;
$$;

-- ============================================================
-- Add series_id FK to invoices table
-- ============================================================
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS series_id UUID REFERENCES public.invoice_series(id);

CREATE INDEX IF NOT EXISTS idx_invoices_series
  ON public.invoices(series_id) WHERE series_id IS NOT NULL;
