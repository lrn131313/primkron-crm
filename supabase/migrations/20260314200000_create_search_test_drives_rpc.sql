-- Enable unaccent for diacritic-insensitive search (Romanian: ă, â, î, ș, ț)
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;

-- RPC: Server-side test drive search with filtering, joining, and pagination
-- Replaces unbounded client-side fetch + JS filtering
-- Uses SECURITY INVOKER so RLS on contracts/customers/cars is respected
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
      c.id,
      c.contract_number,
      c.created_at,
      c.updated_at,
      c.test_drive_date,
      c.test_drive_route,
      c.test_drive_duration,
      c.test_drive_km_start,
      c.test_drive_km_end,
      c.test_drive_interested,
      c.assigned_agent_id,
      c.status,
      c.notes,
      c.customer_id,
      c.car_id,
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
    FROM public.contracts c
    LEFT JOIN public.customers cust ON c.customer_id = cust.id
    LEFT JOIN public.cars car ON c.car_id = car.id
    LEFT JOIN public.profiles p ON c.assigned_agent_id = p.id
    WHERE c.dealership_id = p_dealership_id
      AND c.document_type = 'test_drive'
      -- Customer filter
      AND (p_customer_id IS NULL OR c.customer_id = p_customer_id)
      -- Status filter (multi-select, 'draft' includes 'generated')
      AND (p_statuses IS NULL OR c.status = ANY(p_statuses) OR (
        'draft' = ANY(p_statuses) AND c.status = 'generated'
      ))
      -- Agent filter
      AND (p_agent_ids IS NULL OR c.assigned_agent_id = ANY(p_agent_ids))
      -- Accord filter
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND c.status = 'signed')
        OR (p_accord = 'unsigned' AND c.status IS DISTINCT FROM 'signed')
      )
      -- Date range
      AND (p_date_from IS NULL OR c.test_drive_date >= p_date_from::TIMESTAMPTZ)
      AND (p_date_to IS NULL OR c.test_drive_date < (p_date_to + INTERVAL '1 day')::TIMESTAMPTZ)
      -- Text search (diacritic-insensitive via unaccent)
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
