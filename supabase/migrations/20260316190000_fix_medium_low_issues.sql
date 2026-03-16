-- =============================================================================
-- Migration: Fix medium/low audit issues (#24, #25, #26, #29, #30, #39)
-- Idempotent — safe to run multiple times
-- =============================================================================

-- ---------------------------------------------------------------------------
-- #24 — lead_source CHECK missing 'phone'
-- Drop ALL existing lead_source CHECK constraints (loop), then recreate.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _con_name TEXT;
BEGIN
  FOR _con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.customers'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%lead_source%'
  LOOP
    EXECUTE format('ALTER TABLE public.customers DROP CONSTRAINT %I', _con_name);
    RAISE NOTICE 'Dropped lead_source CHECK constraint: %', _con_name;
  END LOOP;
END $$;

-- Drop the ENUM type if it still lingers from old migrations
DO $$
BEGIN
  -- Only drop if no column depends on it
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'lead_source' AND typtype = 'e') THEN
    BEGIN
      DROP TYPE lead_source;
    EXCEPTION WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'lead_source ENUM still in use — skipping type drop';
    END;
  END IF;
END $$;

DO $$
BEGIN
  ALTER TABLE public.customers
    ADD CONSTRAINT customers_lead_source_check
    CHECK (lead_source IS NULL OR lead_source IN (
      'Showroom', 'Online', 'Referral', 'Facebook', 'Instagram',
      'OLX', 'Autovit', 'Mobile.de', 'Walk-in',
      'Phone', 'phone', 'Email', 'Altele'
    ));
EXCEPTION WHEN duplicate_object THEN
  RAISE NOTICE 'customers_lead_source_check already exists — skipping';
END $$;

-- ---------------------------------------------------------------------------
-- #25 — task_type conflicting allowed values across migrations
-- Drop ALL task_type CHECK constraints (loop), recreate canonical set.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  _con_name TEXT;
BEGIN
  FOR _con_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%task_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.tasks DROP CONSTRAINT %I', _con_name);
    RAISE NOTICE 'Dropped task_type CHECK constraint: %', _con_name;
  END LOOP;
END $$;

DO $$
BEGIN
  ALTER TABLE public.tasks
    ADD CONSTRAINT tasks_task_type_check
    CHECK (task_type IN ('contact', 'documentation', 'delivery', 'other'));
EXCEPTION WHEN duplicate_object THEN
  RAISE NOTICE 'tasks_task_type_check already exists — skipping';
END $$;

-- Drop old ENUM type if it exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'task_type' AND typtype = 'e') THEN
    BEGIN
      DROP TYPE task_type;
    EXCEPTION WHEN dependent_objects_still_exist THEN
      RAISE NOTICE 'task_type ENUM still in use — skipping type drop';
    END;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- #26 — Missing composite unique index customers(dealership_id, cnp_cui)
-- Prevents duplicate CNP/CUI within the same dealership.
-- First: deduplicate existing data (append _dup_N to duplicates, keep oldest).
-- Then: create partial unique index excluding NULL and empty strings.
-- ---------------------------------------------------------------------------
-- Deduplicate: keep oldest record per (dealership_id, cnp_cui), NULL out duplicates
-- (setting to NULL avoids CNP validation trigger and removes from unique index)
UPDATE public.customers c
SET cnp_cui = NULL
FROM (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY dealership_id, cnp_cui ORDER BY created_at ASC
  ) AS rn
  FROM public.customers
  WHERE cnp_cui IS NOT NULL AND TRIM(cnp_cui) != ''
) ranked
WHERE c.id = ranked.id AND ranked.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_dealership_cnp
  ON public.customers(dealership_id, cnp_cui)
  WHERE cnp_cui IS NOT NULL AND NULLIF(TRIM(cnp_cui), '') IS NOT NULL;

-- ---------------------------------------------------------------------------
-- #29 — Missing FK on test_drives/service_orders → cars
-- Check for specific car_id FK using pg_attribute join (not just any FK).
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  -- test_drives.car_id → cars(id) ON DELETE SET NULL
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.test_drives'::regclass
      AND c.confrelid = 'public.cars'::regclass
      AND c.contype = 'f'
      AND a.attname = 'car_id'
  ) THEN
    ALTER TABLE public.test_drives
      ADD CONSTRAINT test_drives_car_id_fkey
      FOREIGN KEY (car_id) REFERENCES public.cars(id) ON DELETE SET NULL;
    RAISE NOTICE 'Added FK test_drives.car_id → cars(id)';
  ELSE
    RAISE NOTICE 'FK test_drives.car_id → cars already exists — skipping';
  END IF;

  -- service_orders.car_id → cars(id) ON DELETE RESTRICT
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
    WHERE c.conrelid = 'public.service_orders'::regclass
      AND c.confrelid = 'public.cars'::regclass
      AND c.contype = 'f'
      AND a.attname = 'car_id'
  ) THEN
    ALTER TABLE public.service_orders
      ADD CONSTRAINT service_orders_car_id_fkey
      FOREIGN KEY (car_id) REFERENCES public.cars(id) ON DELETE RESTRICT;
    RAISE NOTICE 'Added FK service_orders.car_id → cars(id)';
  ELSE
    RAISE NOTICE 'FK service_orders.car_id → cars already exists — skipping';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- #30 — received_invoices: add customer_id column + FK (split for idempotency)
-- ---------------------------------------------------------------------------
ALTER TABLE public.received_invoices
  ADD COLUMN IF NOT EXISTS customer_id UUID;

-- Add FK constraint separately (idempotent via DO block)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.received_invoices'::regclass
      AND conname = 'received_invoices_customer_id_fkey'
  ) THEN
    ALTER TABLE public.received_invoices
      ADD CONSTRAINT received_invoices_customer_id_fkey
      FOREIGN KEY (customer_id) REFERENCES public.customers(id) ON DELETE SET NULL;
    RAISE NOTICE 'Added FK received_invoices.customer_id → customers(id)';
  END IF;
END $$;

-- Backfill customer_id from sender_cui match (best-effort)
UPDATE public.received_invoices ri
SET customer_id = c.id
FROM public.customers c
WHERE ri.customer_id IS NULL
  AND ri.sender_cui IS NOT NULL
  AND c.cnp_cui = ri.sender_cui
  AND c.dealership_id = ri.dealership_id;

CREATE INDEX IF NOT EXISTS idx_received_invoices_customer
  ON public.received_invoices(customer_id);

-- ---------------------------------------------------------------------------
-- #39 — Missing indexes for query performance
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_sale_payments_sale_id
  ON public.sale_payments(sale_id);

CREATE INDEX IF NOT EXISTS idx_communication_logs_customer_created
  ON public.communication_logs(customer_id, created_at);
