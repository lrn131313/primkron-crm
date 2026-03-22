-- ============================================================================
-- Migration: Add representative ID series and number
-- ============================================================================

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS representative_id_series VARCHAR(2),
  ADD COLUMN IF NOT EXISTS representative_id_number VARCHAR(10);

COMMENT ON COLUMN customers.representative_id_series IS 'Serie CI reprezentant legal (ex: BV, IF, B)';
COMMENT ON COLUMN customers.representative_id_number IS 'Numar CI reprezentant legal (6 cifre)';
