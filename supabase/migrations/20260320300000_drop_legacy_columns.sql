-- Drop deprecated columns. Data has been migrated to cnp/cui and representative_first_name/representative_last_name.
-- Backfill migration: 20260319210000_backfill_cnp_cui_split.sql

-- Verify backfill completeness before dropping
DO $$
DECLARE
  v_missing_cnp INTEGER;
  v_missing_rep INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_missing_cnp
  FROM customers
  WHERE cnp_cui IS NOT NULL
    AND cnp IS NULL
    AND cui IS NULL;

  IF v_missing_cnp > 0 THEN
    RAISE EXCEPTION 'Found % customers with cnp_cui but no cnp/cui — run backfill first', v_missing_cnp;
  END IF;

  SELECT COUNT(*) INTO v_missing_rep
  FROM customers
  WHERE representative_name IS NOT NULL
    AND representative_first_name IS NULL
    AND representative_last_name IS NULL;

  IF v_missing_rep > 0 THEN
    RAISE EXCEPTION 'Found % customers with representative_name but no split fields — run backfill first', v_missing_rep;
  END IF;
END $$;

-- Drop columns
ALTER TABLE public.customers DROP COLUMN IF EXISTS cnp_cui;
ALTER TABLE public.customers DROP COLUMN IF EXISTS representative_name;
