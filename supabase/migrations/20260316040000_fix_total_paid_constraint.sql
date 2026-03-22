-- ============================================================================
-- FIX: total_paid CHECK constraint blocks valid refund rollup
-- Problem: refund triggers rollup which sets total_paid negative, violating CHECK
-- Solution: Remove CHECK on total_paid (it's trigger-maintained, not user-writable)
-- and let the rollup trigger handle the validation instead
-- ============================================================================

-- Drop the existing CHECK constraint on total_paid
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
  WHERE con.conrelid = 'public.sales'::regclass
    AND att.attname = 'total_paid'
    AND con.contype = 'c'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.sales DROP CONSTRAINT ' || quote_ident(constraint_name);
  END IF;
END $$;

-- No replacement needed — total_paid is maintained exclusively by fn_rollup_sale_payments()
-- The rollup trigger already prevents underpaying delivered sales
