-- =====================================================
-- Migration: Fix RPC cross-tenant access + cleanup trigger
-- =====================================================
-- 1. CRITICAL: get_monthly_sales, get_top_brands_sold, get_dealership_stats
--    accept any dealership_id without verifying the caller belongs to it.
--    Fix: add auth check (profiles + saas_admin bypass) before query.
--
-- 2. HIGH: trigger_cleanup_dealership_storage uses OLD.name but the
--    dealerships table column is company_name.
--    Fix: replace the trigger function with corrected column reference.
-- =====================================================

-- =====================================================
-- 1. Fix get_monthly_sales — add tenant auth check
-- =====================================================
DROP FUNCTION IF EXISTS public.get_monthly_sales(UUID);

CREATE OR REPLACE FUNCTION public.get_monthly_sales(p_dealership_id UUID)
RETURNS TABLE (
  month_label TEXT,
  total_sales BIGINT,
  total_revenue NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tenant isolation: caller must belong to dealership or be saas_admin
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    TO_CHAR(m.month_start, 'Mon YYYY') AS month_label,
    COALESCE(COUNT(c.id), 0)::BIGINT AS total_sales,
    COALESCE(SUM(c.sale_price), 0)::NUMERIC AS total_revenue
  FROM generate_series(
    DATE_TRUNC('month', NOW()) - INTERVAL '11 months',
    DATE_TRUNC('month', NOW()),
    '1 month'::INTERVAL
  ) AS m(month_start)
  LEFT JOIN contracts c
    ON c.dealership_id = p_dealership_id
    AND c.document_type IN ('cvcs', 'cvc_cadru')
    AND c.status = 'signed'
    AND c.signed_date IS NOT NULL
    AND DATE_TRUNC('month', c.signed_date::DATE) = m.month_start
  GROUP BY m.month_start
  ORDER BY m.month_start ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_monthly_sales(UUID) TO authenticated;

-- =====================================================
-- 2. Fix get_top_brands_sold — add tenant auth check
-- =====================================================
DROP FUNCTION IF EXISTS public.get_top_brands_sold(UUID);

CREATE OR REPLACE FUNCTION public.get_top_brands_sold(p_dealership_id UUID)
RETURNS TABLE (
  brand TEXT,
  sold_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tenant isolation: caller must belong to dealership or be saas_admin
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    ca.make AS brand,
    COUNT(*)::BIGINT AS sold_count
  FROM contracts c
  JOIN cars ca ON ca.id = c.car_id
  WHERE c.dealership_id = p_dealership_id
    AND c.document_type IN ('cvcs', 'cvc_cadru')
    AND c.status = 'signed'
    AND ca.make IS NOT NULL
  GROUP BY ca.make
  ORDER BY sold_count DESC
  LIMIT 10;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_top_brands_sold(UUID) TO authenticated;

-- =====================================================
-- 3. Fix get_dealership_stats — add tenant auth check
-- Latest definition from 20260306200000 (6-column return)
-- =====================================================
DROP FUNCTION IF EXISTS public.get_dealership_stats(UUID);

CREATE OR REPLACE FUNCTION public.get_dealership_stats(p_dealership_id UUID)
RETURNS TABLE(
  total_customers BIGINT,
  active_customers BIGINT,
  total_cars BIGINT,
  available_cars BIGINT,
  active_deals BIGINT,
  total_revenue NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tenant isolation: caller must belong to dealership or be saas_admin
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.customers
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL
    ) AS total_customers,

    (SELECT count(*) FROM public.customers
      WHERE dealership_id = p_dealership_id
        AND deleted_at IS NULL
        AND lead_status NOT IN ('inactiv', 'refuzat')
    ) AS active_customers,

    (SELECT count(*) FROM public.cars
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL
    ) AS total_cars,

    (SELECT count(*) FROM public.cars
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL AND status = 'available'
    ) AS available_cars,

    (SELECT count(*) FROM public.sales_pipeline
      WHERE dealership_id = p_dealership_id
        AND stage NOT IN ('castigat', 'pierdut')
    ) AS active_deals,

    (SELECT COALESCE(sum(sale_price), 0) FROM public.contracts
      WHERE dealership_id = p_dealership_id AND status = 'signed'
    ) AS total_revenue;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_dealership_stats(UUID) TO authenticated;

-- =====================================================
-- 4. Fix cleanup trigger — OLD.name → OLD.company_name
-- =====================================================
CREATE OR REPLACE FUNCTION public.trigger_cleanup_dealership_storage()
RETURNS TRIGGER AS $$
DECLARE
  project_url TEXT;
  service_key TEXT;
  request_id BIGINT;
BEGIN
  -- Get settings from Supabase Vault or environment
  SELECT decrypted_secret INTO project_url
    FROM vault.decrypted_secrets
    WHERE name = 'supabase_url'
    LIMIT 1;

  SELECT decrypted_secret INTO service_key
    FROM vault.decrypted_secrets
    WHERE name = 'service_role_key'
    LIMIT 1;

  -- If secrets not found, try app settings
  IF project_url IS NULL THEN
    project_url := current_setting('app.settings.supabase_url', true);
  END IF;

  IF service_key IS NULL THEN
    service_key := current_setting('app.settings.service_role_key', true);
  END IF;

  -- Only proceed if we have the required configuration
  IF project_url IS NOT NULL AND service_key IS NOT NULL THEN
    -- Make async HTTP POST request to Edge Function
    SELECT net.http_post(
      url := project_url || '/functions/v1/cleanup-dealership-storage',
      body := jsonb_build_object(
        'type', 'DELETE',
        'table', 'dealerships',
        'record', NULL,
        'old_record', jsonb_build_object(
          'id', OLD.id::TEXT,
          'name', OLD.company_name
        )
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || service_key
      )
    ) INTO request_id;

    RAISE LOG 'Cleanup storage request sent for dealership %, request_id: %', OLD.id, request_id;
  ELSE
    RAISE WARNING 'Cannot cleanup storage: missing supabase_url or service_role_key configuration';
  END IF;

  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger already exists from original migration, no need to recreate —
-- it references the function by name, so replacing the function is sufficient.
