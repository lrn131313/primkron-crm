-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Agent-level RLS on test_drives
--    Agents can only UPDATE/DELETE their own test drives (assigned_agent_id = auth.uid())
--    Owners/admins can UPDATE/DELETE any test drive in their dealership
--    SELECT remains dealership-wide (agents see all test drives)
-- ─────────────────────────────────────────────────────────────────────────────

-- Helper: check if user is owner or saas_admin
CREATE OR REPLACE FUNCTION public.is_owner_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('owner', 'saas_admin')
  );
$$;

-- UPDATE: owner/admin can update any, agent can only update their own
DROP POLICY IF EXISTS "test_drives_update" ON public.test_drives;
CREATE POLICY "test_drives_update"
  ON public.test_drives FOR UPDATE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND (
      public.is_owner_or_admin()
      OR assigned_agent_id = auth.uid()
      OR created_by = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- DELETE: owner/admin can delete any, agent can only delete their own
DROP POLICY IF EXISTS "test_drives_delete" ON public.test_drives;
CREATE POLICY "test_drives_delete"
  ON public.test_drives FOR DELETE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
    AND (
      public.is_owner_or_admin()
      OR assigned_agent_id = auth.uid()
      OR created_by = auth.uid()
    )
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Add customer_feedback and test_drive_checklist to search_test_drives RPC
-- ─────────────────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.search_test_drives(UUID, TEXT, TEXT[], UUID[], TEXT, DATE, DATE, UUID, INT, INT);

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
  customer_feedback TEXT,
  test_drive_checklist JSONB,
  contract_id UUID,
  created_by UUID,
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
      ''::TEXT AS contract_number,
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
      td.customer_feedback,
      td.test_drive_checklist,
      td.contract_id,
      td.created_by,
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
      AND (p_customer_id IS NULL OR td.customer_id = p_customer_id)
      AND (p_statuses IS NULL OR td.status = ANY(p_statuses) OR (
        'scheduled' = ANY(p_statuses) AND td.status = 'scheduled'
      ))
      AND (p_agent_ids IS NULL OR td.assigned_agent_id = ANY(p_agent_ids))
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND td.status = 'completed')
        OR (p_accord = 'unsigned' AND td.status IS DISTINCT FROM 'completed')
      )
      AND (p_date_from IS NULL OR td.test_drive_date >= p_date_from::TIMESTAMPTZ)
      AND (p_date_to IS NULL OR td.test_drive_date < (p_date_to + INTERVAL '1 day')::TIMESTAMPTZ)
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
