-- =============================================================================
-- Migration: Add e-Transport fields to sales table
-- For declaring vehicle transport in ANAF RO e-Transport system
-- Required when: delivery_type = 'transport' AND sale_price > 10,000 RON
-- =============================================================================

-- e-Transport tracking fields on sales
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS etransport_uit TEXT,              -- UIT code from ANAF
  ADD COLUMN IF NOT EXISTS etransport_status TEXT DEFAULT 'not_required'
    CHECK (etransport_status IN ('not_required', 'draft', 'sent', 'confirmed', 'error')),
  ADD COLUMN IF NOT EXISTS etransport_upload_id TEXT,        -- ANAF upload index
  ADD COLUMN IF NOT EXISTS etransport_error TEXT,            -- Error message from ANAF
  ADD COLUMN IF NOT EXISTS etransport_sent_at TIMESTAMPTZ,   -- When declaration was sent
  ADD COLUMN IF NOT EXISTS etransport_data JSONB;            -- Transport declaration details

-- Constraint: UIT must exist when status is 'confirmed'
ALTER TABLE public.sales
  ADD CONSTRAINT etransport_uit_required
    CHECK (etransport_status != 'confirmed' OR etransport_uit IS NOT NULL);

-- Index for filtering sales needing e-Transport
CREATE INDEX IF NOT EXISTS idx_sales_etransport_status
  ON public.sales(etransport_status)
  WHERE etransport_status != 'not_required';

-- COMMENT: etransport_data JSONB stores:
-- {
--   "cod_birou_vamal": "...",       -- customs office code (if international)
--   "cod_punct_trecere": "...",     -- border crossing point
--   "nr_vehicul": "...",            -- transport vehicle plate number
--   "nr_remorca": "...",            -- trailer plate number (if any)
--   "tara_org": "RO",              -- origin country
--   "loc_start_addr": "...",       -- start address
--   "loc_start_city": "...",       -- start city
--   "loc_start_county": "...",     -- start county
--   "loc_end_addr": "...",         -- end address
--   "loc_end_city": "...",         -- end city
--   "loc_end_county": "...",       -- end county
--   "data_transport": "...",       -- transport date
--   "greutate_bruta": 0,           -- gross weight (kg)
--   "scop_operatiune": "...",      -- operation purpose code
--   "tip_operatiune": "...",       -- operation type code
--   "cod_nc": "8703"               -- NC code for vehicles
-- }
