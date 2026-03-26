-- Add unique constraints for CNP and CUI per dealership
-- Partial unique indexes: only enforce when the field is not null/empty

-- CNP unique per dealership (for individual customers)
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_unique_cnp_per_dealership
  ON customers (dealership_id, cnp)
  WHERE cnp IS NOT NULL AND cnp != '' AND deleted_at IS NULL;

-- CUI unique per dealership (for business customers)
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_unique_cui_per_dealership
  ON customers (dealership_id, cui)
  WHERE cui IS NOT NULL AND cui != '' AND deleted_at IS NULL;

-- Comment explaining the indexes
COMMENT ON INDEX idx_customers_unique_cnp_per_dealership IS 'Prevents duplicate CNP within the same dealership for active customers';
COMMENT ON INDEX idx_customers_unique_cui_per_dealership IS 'Prevents duplicate CUI within the same dealership for active customers';
