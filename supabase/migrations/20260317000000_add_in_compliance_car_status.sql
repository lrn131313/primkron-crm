-- Add 'in_compliance' to cars.status CHECK constraint
-- UI already uses this value but DB constraint doesn't include it
DO $$
DECLARE
  _con_name TEXT;
BEGIN
  -- Drop existing cars_status_check
  FOR _con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.cars'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
      AND pg_get_constraintdef(oid) ILIKE '%available%'
  LOOP
    EXECUTE format('ALTER TABLE public.cars DROP CONSTRAINT %I', _con_name);
    RAISE NOTICE 'Dropped cars status CHECK: %', _con_name;
  END LOOP;
END $$;

-- Recreate with in_compliance added
DO $$
BEGIN
  ALTER TABLE public.cars
    ADD CONSTRAINT cars_status_check
    CHECK (status IN ('available', 'reserved', 'sold', 'in_transit', 'sold_pending', 'in_compliance'));
EXCEPTION WHEN duplicate_object THEN
  RAISE NOTICE 'cars_status_check already exists';
END $$;
