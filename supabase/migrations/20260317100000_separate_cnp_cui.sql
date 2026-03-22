-- ============================================================================
-- Migration: Separate cnp_cui into distinct columns
-- ============================================================================
-- Problem: cnp_cui stores both CNP (persons) and CUI (companies) in one column.
-- Solution: Add separate columns, migrate data, keep cnp_cui for backwards compat.
-- ============================================================================

-- Step 1: Add new columns
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS cnp VARCHAR(13),
  ADD COLUMN IF NOT EXISTS cui VARCHAR(20),
  ADD COLUMN IF NOT EXISTS representative_cnp VARCHAR(13);

-- Step 2: Migrate existing data based on customer_type
UPDATE customers
SET cnp = cnp_cui
WHERE customer_type = 'individual'
  AND cnp_cui IS NOT NULL
  AND cnp_cui != '';

UPDATE customers
SET cui = cnp_cui
WHERE customer_type = 'business'
  AND cnp_cui IS NOT NULL
  AND cnp_cui != '';

-- Step 3: Add comments for documentation
COMMENT ON COLUMN customers.cnp IS 'CNP (Cod Numeric Personal) - doar persoane fizice, 13 cifre';
COMMENT ON COLUMN customers.cui IS 'CUI (Cod Unic de Identificare) - doar persoane juridice';
COMMENT ON COLUMN customers.representative_cnp IS 'CNP reprezentant legal - pentru contracte cu persoane juridice';

-- Step 4: Keep cnp_cui as computed/synced column for backwards compatibility
-- We'll handle this in application code during transition period
-- DROP COLUMN will happen in a future migration after all code is updated

-- Step 5: Create index for CUI lookups (used in e-Factura)
CREATE INDEX IF NOT EXISTS idx_customers_cui ON customers(cui) WHERE cui IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_customers_cnp ON customers(cnp) WHERE cnp IS NOT NULL;
