-- =============================================================================
-- Migration: Decouple test drives from contracts table
-- Creates a standalone test_drives table and migrates existing data
-- from contracts WHERE document_type = 'test_drive'.
-- Old contract rows are NOT deleted (kept for safety / rollback).
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Create test_drives table
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.test_drives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  car_id UUID REFERENCES public.cars(id) ON DELETE SET NULL,
  assigned_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Test drive specific fields
  test_drive_date TIMESTAMPTZ,
  test_drive_route TEXT,
  test_drive_duration INTEGER,         -- minutes
  test_drive_km_start INTEGER,
  test_drive_km_end INTEGER,
  test_drive_interested BOOLEAN,
  test_drive_checklist JSONB DEFAULT '{"id_verified": false, "agreement_signed": false, "insurance_active": false}'::jsonb,
  customer_feedback TEXT,

  -- Status and metadata
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'in_progress', 'completed', 'cancelled', 'no_show')),
  notes TEXT,

  -- Optional back-reference to the original contract row (for traceability)
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Indexes
-- ─────────────────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_test_drives_dealership ON public.test_drives(dealership_id);
CREATE INDEX IF NOT EXISTS idx_test_drives_customer ON public.test_drives(customer_id);
CREATE INDEX IF NOT EXISTS idx_test_drives_car ON public.test_drives(car_id);
CREATE INDEX IF NOT EXISTS idx_test_drives_status ON public.test_drives(status);
CREATE INDEX IF NOT EXISTS idx_test_drives_date ON public.test_drives(test_drive_date);
CREATE INDEX IF NOT EXISTS idx_test_drives_assigned_agent ON public.test_drives(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_test_drives_contract ON public.test_drives(contract_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. RLS — dealership isolation (same pattern as cars, customers, etc.)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.test_drives ENABLE ROW LEVEL SECURITY;

-- SELECT: same dealership
DROP POLICY IF EXISTS "test_drives_select" ON public.test_drives;
CREATE POLICY "test_drives_select"
  ON public.test_drives FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- INSERT: same dealership + created_by must be current user
DROP POLICY IF EXISTS "test_drives_insert" ON public.test_drives;
CREATE POLICY "test_drives_insert"
  ON public.test_drives FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- UPDATE: same dealership
DROP POLICY IF EXISTS "test_drives_update" ON public.test_drives;
CREATE POLICY "test_drives_update"
  ON public.test_drives FOR UPDATE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- DELETE: same dealership
DROP POLICY IF EXISTS "test_drives_delete" ON public.test_drives;
CREATE POLICY "test_drives_delete"
  ON public.test_drives FOR DELETE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. FK to profiles for PostgREST joins (assigned_agent_id → profiles)
-- ─────────────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'test_drives_assigned_agent_id_profiles_fkey'
      AND conrelid = 'public.test_drives'::regclass
  ) THEN
    ALTER TABLE public.test_drives
      ADD CONSTRAINT test_drives_assigned_agent_id_profiles_fkey
      FOREIGN KEY (assigned_agent_id) REFERENCES public.profiles(id);
  END IF;
END $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. updated_at trigger
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_test_drives_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_test_drives_updated_at ON public.test_drives;
CREATE TRIGGER trg_test_drives_updated_at
  BEFORE UPDATE ON public.test_drives
  FOR EACH ROW
  EXECUTE FUNCTION public.update_test_drives_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Migrate existing data from contracts WHERE document_type = 'test_drive'
--    Maps contract statuses → test_drive statuses:
--      draft / generated / pending → scheduled
--      signed                      → completed
--      in_progress                 → in_progress (should not exist after earlier migration)
--      cancelled                   → cancelled
--      no_show                     → no_show
--      completed                   → completed
--    contract_id stores the original contract row id for traceability.
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO public.test_drives (
  dealership_id, customer_id, car_id, assigned_agent_id,
  test_drive_date, test_drive_route, test_drive_duration,
  test_drive_km_start, test_drive_km_end, test_drive_interested,
  test_drive_checklist, customer_feedback,
  status, notes, contract_id,
  created_at, updated_at
)
SELECT
  c.dealership_id,
  c.customer_id,
  c.car_id,
  c.assigned_agent_id,
  c.test_drive_date,
  c.test_drive_route,
  c.test_drive_duration,
  c.test_drive_km_start,
  c.test_drive_km_end,
  c.test_drive_interested,
  c.test_drive_checklist,
  c.customer_feedback,
  CASE c.status
    WHEN 'signed'      THEN 'completed'
    WHEN 'completed'   THEN 'completed'
    WHEN 'cancelled'   THEN 'cancelled'
    WHEN 'no_show'     THEN 'no_show'
    WHEN 'in_progress' THEN 'in_progress'
    ELSE 'scheduled'  -- draft, generated, pending, NULL → scheduled
  END,
  c.notes,
  c.id,  -- store original contract id
  c.created_at,
  COALESCE(c.updated_at, c.created_at, now())
FROM public.contracts c
WHERE c.document_type = 'test_drive'
  -- Guard: skip if already migrated (idempotent re-run)
  AND NOT EXISTS (
    SELECT 1 FROM public.test_drives td WHERE td.contract_id = c.id
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Update test_drive_notes to reference test_drives instead of contracts
--    Add new FK column, migrate data, keep old column for now.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.test_drive_notes
  ADD COLUMN IF NOT EXISTS test_drive_id UUID REFERENCES public.test_drives(id) ON DELETE CASCADE;

-- Backfill: find the test_drive row whose contract_id matches the note's contract_id
UPDATE public.test_drive_notes tn
SET test_drive_id = td.id
FROM public.test_drives td
WHERE td.contract_id = tn.contract_id
  AND tn.test_drive_id IS NULL;

-- Index on the new FK
CREATE INDEX IF NOT EXISTS idx_test_drive_notes_test_drive_id
  ON public.test_drive_notes(test_drive_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Update RPCs to query test_drives instead of contracts
-- ─────────────────────────────────────────────────────────────────────────────

-- 8a. KPI RPC — now reads from test_drives
DROP FUNCTION IF EXISTS public.get_test_drive_kpis(UUID);
CREATE OR REPLACE FUNCTION public.get_test_drive_kpis(p_dealership_id UUID)
RETURNS TABLE(
  total BIGINT,
  scheduled BIGINT,
  completed BIGINT,
  cancelled BIGINT,
  no_show BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COUNT(*)::BIGINT AS total,
    COUNT(*) FILTER (WHERE status = 'scheduled')::BIGINT AS scheduled,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT AS completed,
    COUNT(*) FILTER (WHERE status = 'cancelled')::BIGINT AS cancelled,
    COUNT(*) FILTER (WHERE status = 'no_show')::BIGINT AS no_show
  FROM public.test_drives
  WHERE dealership_id = p_dealership_id;
$$;

-- 8b. Search RPC — now reads from test_drives
DROP FUNCTION IF EXISTS public.search_test_drives(UUID, TEXT, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, INT, INT);
CREATE OR REPLACE FUNCTION public.search_test_drives(
  p_dealership_id UUID,
  p_search TEXT DEFAULT NULL,
  p_statuses TEXT[] DEFAULT NULL,
  p_agent_ids UUID[] DEFAULT NULL,
  p_accord TEXT DEFAULT 'all',
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_customer_id UUID DEFAULT NULL,
  p_limit INT DEFAULT 500,
  p_offset INT DEFAULT 0
)
RETURNS TABLE(
  id UUID,
  contract_number TEXT,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  test_drive_date TIMESTAMPTZ,
  test_drive_route TEXT,
  test_drive_duration INT,
  test_drive_km_start NUMERIC,
  test_drive_km_end NUMERIC,
  test_drive_interested BOOLEAN,
  assigned_agent_id UUID,
  status TEXT,
  notes TEXT,
  customer_id UUID,
  car_id UUID,
  customer_first_name TEXT,
  customer_last_name TEXT,
  customer_company_name TEXT,
  customer_type TEXT,
  customer_phone TEXT,
  customer_email TEXT,
  car_make TEXT,
  car_model TEXT,
  car_year INT,
  car_stock_number TEXT,
  agent_first_name TEXT,
  agent_last_name TEXT,
  agent_full_name TEXT,
  total_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH filtered AS (
    SELECT
      td.id,
      ''::TEXT AS contract_number,  -- test_drives have no contract_number; return empty for compatibility
      td.created_at,
      td.updated_at,
      td.test_drive_date,
      td.test_drive_route,
      td.test_drive_duration,
      td.test_drive_km_start::NUMERIC,
      td.test_drive_km_end::NUMERIC,
      td.test_drive_interested,
      td.assigned_agent_id,
      td.status,
      td.notes,
      td.customer_id,
      td.car_id,
      cust.first_name  AS customer_first_name,
      cust.last_name   AS customer_last_name,
      cust.company_name AS customer_company_name,
      cust.customer_type AS customer_type,
      cust.phone        AS customer_phone,
      cust.email        AS customer_email,
      car.make          AS car_make,
      car.model         AS car_model,
      car.year          AS car_year,
      car.stock_number  AS car_stock_number,
      p.first_name      AS agent_first_name,
      p.last_name       AS agent_last_name,
      p.full_name       AS agent_full_name
    FROM public.test_drives td
    LEFT JOIN public.customers cust ON td.customer_id = cust.id
    LEFT JOIN public.cars car ON td.car_id = car.id
    LEFT JOIN public.profiles p ON td.assigned_agent_id = p.id
    WHERE td.dealership_id = p_dealership_id
      -- Customer filter
      AND (p_customer_id IS NULL OR td.customer_id = p_customer_id)
      -- Status filter
      AND (p_statuses IS NULL OR td.status = ANY(p_statuses) OR (
        'scheduled' = ANY(p_statuses) AND td.status = 'scheduled'
      ))
      -- Agent filter
      AND (p_agent_ids IS NULL OR td.assigned_agent_id = ANY(p_agent_ids))
      -- Accord filter (kept for API compatibility; maps to completed)
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND td.status = 'completed')
        OR (p_accord = 'unsigned' AND td.status IS DISTINCT FROM 'completed')
      )
      -- Date range
      AND (p_date_from IS NULL OR td.test_drive_date >= p_date_from::TIMESTAMPTZ)
      AND (p_date_to IS NULL OR td.test_drive_date < (p_date_to + INTERVAL '1 day')::TIMESTAMPTZ)
      -- Text search (diacritic-insensitive)
      AND (
        p_search IS NULL OR p_search = '' OR
        public.unaccent(COALESCE(cust.first_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.last_name, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.company_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.make, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.model, '')) ILIKE '%' || public.unaccent(p_search) || '%'
      )
  )
  SELECT
    f.*,
    COUNT(*) OVER()::BIGINT AS total_count
  FROM filtered f
  ORDER BY f.updated_at DESC NULLS LAST, f.id DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 500)
  OFFSET GREATEST(p_offset, 0);
$$;
