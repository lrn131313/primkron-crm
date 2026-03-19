-- Add Intrastat-related fields to cars table.
-- These are needed for the official Intrastat declaration (INS).

ALTER TABLE public.cars
  ADD COLUMN IF NOT EXISTS nc8_code text,
  ADD COLUMN IF NOT EXISTS net_weight_kg integer,
  ADD COLUMN IF NOT EXISTS transport_mode text,
  ADD COLUMN IF NOT EXISTS delivery_conditions text,
  ADD COLUMN IF NOT EXISTS transaction_nature text;

COMMENT ON COLUMN public.cars.nc8_code IS 'Nomenclatura Combinată 8 cifre (ex: 87032290)';
COMMENT ON COLUMN public.cars.net_weight_kg IS 'Masa netă în kg (fără ambalaj)';
COMMENT ON COLUMN public.cars.transport_mode IS 'Mod de transport la frontieră (rutier, feroviar, etc.)';
COMMENT ON COLUMN public.cars.delivery_conditions IS 'Condiții de livrare Incoterms (EXW, FCA, DAP, etc.)';
COMMENT ON COLUMN public.cars.transaction_nature IS 'Natura tranzacției Intrastat (vânzare-cumpărare, retur, etc.)';
