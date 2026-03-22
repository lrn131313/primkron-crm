-- ============================================================================
-- Migration: Split representative_name into first_name + last_name
-- ============================================================================

-- Step 1: Add new columns
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS representative_first_name VARCHAR(100),
  ADD COLUMN IF NOT EXISTS representative_last_name VARCHAR(100);

-- Step 2: Migrate existing data (split on first space)
UPDATE customers
SET
  representative_first_name = CASE
    WHEN representative_name IS NOT NULL AND representative_name LIKE '% %'
    THEN TRIM(SUBSTRING(representative_name FROM 1 FOR POSITION(' ' IN representative_name) - 1))
    ELSE representative_name
  END,
  representative_last_name = CASE
    WHEN representative_name IS NOT NULL AND representative_name LIKE '% %'
    THEN TRIM(SUBSTRING(representative_name FROM POSITION(' ' IN representative_name) + 1))
    ELSE NULL
  END
WHERE representative_name IS NOT NULL AND representative_name != '';

-- Step 3: Add comments
COMMENT ON COLUMN customers.representative_first_name IS 'Prenume reprezentant legal - persoane juridice';
COMMENT ON COLUMN customers.representative_last_name IS 'Nume reprezentant legal - persoane juridice';

-- Keep representative_name for backwards compatibility during transition
