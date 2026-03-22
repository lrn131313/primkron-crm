-- =====================================================
-- Migration: Add fields required for document templates
-- (Contract Vanzare-Cumparare, Oferta Auto, PVR)
-- =====================================================

-- 1. DEALERSHIPS - date bancare + cod postal
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS iban TEXT;
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS bank_branch TEXT;

-- 2. CARS - date tehnice si documente vehicul
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS engine_serial TEXT;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS engine_capacity_cc INTEGER;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS emission_standard TEXT;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS co2_emissions INTEGER;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS civ_series TEXT;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS registration_number TEXT;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS num_keys INTEGER DEFAULT 2;
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS fabrication_date TEXT;

-- 3. CUSTOMERS - date PJ (persoana juridica)
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS reg_commerce TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS representative_name TEXT;
ALTER TABLE public.customers ADD COLUMN IF NOT EXISTS representative_position TEXT;

-- 4. CONTRACTS - suport multi-tip documente
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS contract_type TEXT
  CHECK (contract_type IN ('vanzare_cumparare', 'oferta', 'pvr')) DEFAULT 'vanzare_cumparare';
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS delivery_term_days INTEGER DEFAULT 1;
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS discount DECIMAL(10, 2) DEFAULT 0;
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS docx_url TEXT;

-- Index pe contract_type pentru filtrare rapida
CREATE INDEX IF NOT EXISTS idx_contracts_type ON public.contracts(dealership_id, contract_type);

-- Index pe registration_number pentru cautare rapida
CREATE INDEX IF NOT EXISTS idx_cars_registration ON public.cars(registration_number) WHERE registration_number IS NOT NULL;
