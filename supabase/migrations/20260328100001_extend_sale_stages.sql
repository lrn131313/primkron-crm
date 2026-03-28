-- Extend sale pipeline with pre-decision stages + lost reason tracking
-- sales.status is TEXT with CHECK constraint, not an enum type

-- Step 1: Drop existing CHECK constraint on status and recreate with new values
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  -- Find the existing CHECK constraint on sales.status
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
  WHERE con.conrelid = 'public.sales'::regclass
    AND att.attname = 'status'
    AND con.contype = 'c'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.sales DROP CONSTRAINT ' || constraint_name;
  END IF;

  -- Recreate with all values (old + new)
  ALTER TABLE public.sales ADD CONSTRAINT sales_status_check
    CHECK (status IN (
      -- New pre-decision stages
      'prospect', 'calificat', 'oferta', 'negociere',
      -- New post-decision stages
      'castigat', 'pregatire_livrare', 'livrat', 'pierdut',
      -- Legacy statuses (backward compat)
      'waiting_payment', 'preparation', 'documents', 'ready', 'delivered', 'cancelled'
    ));
END $$;

-- Step 2: Add lost_reason columns and deal_probability
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS lost_reason_detail TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS deal_probability INTEGER DEFAULT 0;

-- Step 3: CHECK constraint — lost_reason required when status = 'pierdut'
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_lost_reason_required'
  ) THEN
    ALTER TABLE sales ADD CONSTRAINT chk_lost_reason_required
      CHECK (status <> 'pierdut' OR lost_reason IS NOT NULL);
  END IF;
END $$;
