-- =====================================================
-- Fix lead_source constraint conflict
-- Problem: CHECK constraint on customers.lead_source AND a PostgreSQL
-- ENUM TYPE both named 'lead_source' exist with outdated values that
-- don't match what the frontend actually uses.
-- Solution: Drop both, recreate CHECK with correct frontend values.
-- =====================================================

-- 1. Drop the CHECK constraint (name may vary by environment)
DO $$
DECLARE
  _con_name TEXT;
BEGIN
  SELECT conname INTO _con_name
  FROM pg_constraint
  WHERE conrelid = 'customers'::regclass
    AND conname ILIKE '%lead_source%'
    AND contype = 'c';

  IF _con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE customers DROP CONSTRAINT %I', _con_name);
    RAISE NOTICE 'Dropped CHECK constraint: %', _con_name;
  ELSE
    RAISE NOTICE 'No lead_source CHECK constraint found — skipping';
  END IF;
END $$;

-- 2. Drop the ENUM type if it exists
DROP TYPE IF EXISTS lead_source;

-- 3. Recreate CHECK constraint with the values the frontend actually uses
ALTER TABLE customers
  ADD CONSTRAINT customers_lead_source_check
  CHECK (lead_source IS NULL OR lead_source IN (
    'Showroom',
    'Online',
    'Referral',
    'Facebook',
    'Instagram',
    'OLX',
    'Autovit',
    'Mobile.de',
    'Walk-in',
    'Phone',
    'Email',
    'Altele'
  ));
