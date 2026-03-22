-- =============================================================================
-- Migration: Create received_invoices table for SPV inbox sync
-- Stores invoices received from suppliers via ANAF e-Factura system
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.received_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,

  -- ANAF message metadata (from listaMesajeFactura response)
  anaf_message_id TEXT NOT NULL,               -- 'id' field — used with /descarcare
  anaf_upload_index TEXT,                      -- 'id_solicitare' — original upload index
  message_type TEXT NOT NULL DEFAULT 'FACTURA PRIMITA'
    CHECK (message_type IN ('FACTURA PRIMITA', 'FACTURA TRIMISA', 'ERORI FACTURA', 'MESAJ CUMPARATOR PRIMIT', 'MESAJ CUMPARATOR TRANSMIS')),
  message_details TEXT,                        -- 'detalii' field

  -- Supplier/buyer CIF from message
  sender_cui TEXT,                             -- 'cif_emitent'
  receiver_cui TEXT,                           -- 'cif_beneficiar'

  -- Invoice data (extracted from downloaded XML)
  invoice_number TEXT,
  invoice_date DATE,
  supplier_name TEXT,
  total_without_vat NUMERIC,
  vat_total NUMERIC,
  total_with_vat NUMERIC,
  currency TEXT DEFAULT 'RON',

  -- Processing status
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'downloaded', 'processed', 'ignored', 'error')),

  -- Storage
  xml_storage_path TEXT,                       -- path in efactura-xml bucket
  anaf_created_at TIMESTAMPTZ,                 -- 'data_creare' from ANAF

  -- Timestamps
  downloaded_at TIMESTAMPTZ,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Prevent duplicate imports
  UNIQUE (dealership_id, anaf_message_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_received_invoices_dealership
  ON public.received_invoices(dealership_id, anaf_created_at DESC);
CREATE INDEX IF NOT EXISTS idx_received_invoices_status
  ON public.received_invoices(dealership_id, status);
CREATE INDEX IF NOT EXISTS idx_received_invoices_sender
  ON public.received_invoices(sender_cui);

-- RLS
ALTER TABLE public.received_invoices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "received_invoices_select" ON public.received_invoices
  FOR SELECT USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "received_invoices_insert" ON public.received_invoices
  FOR INSERT WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "received_invoices_update" ON public.received_invoices
  FOR UPDATE USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "received_invoices_delete" ON public.received_invoices
  FOR DELETE USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- Updated_at trigger
CREATE TRIGGER trg_received_invoices_updated_at
  BEFORE UPDATE ON public.received_invoices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ─────────────────────────────────────────────────────────────────────────────
-- Add last_synced_at to dealership_settings for tracking SPV sync time
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS spv_last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS spv_last_sync_count INT DEFAULT 0;
