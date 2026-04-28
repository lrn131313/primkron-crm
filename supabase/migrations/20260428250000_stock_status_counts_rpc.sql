-- =====================================================
-- RPC: get_stock_status_counts
-- =====================================================
-- Server-side aggregation for the dashboard "Stoc per Status" donut.
-- Replaces client-side counting that fetched every car.status row.
--
-- Tenant isolation follows the same pattern as get_monthly_sales /
-- get_top_brands_sold (migration 20260315200000): caller must belong
-- to the dealership or be saas_admin.
--
-- NULL status is reported as label 'unknown' so data-quality issues
-- surface instead of being silently bucketed as 'available'.
-- =====================================================

DROP FUNCTION IF EXISTS public.get_stock_status_counts(UUID);

CREATE OR REPLACE FUNCTION public.get_stock_status_counts(p_dealership_id UUID)
RETURNS TABLE (
  status TEXT,
  count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Tenant isolation
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(c.status::TEXT, 'unknown') AS status,
    COUNT(*)::BIGINT AS count
  FROM public.cars c
  WHERE c.dealership_id = p_dealership_id
    AND c.deleted_at IS NULL
  GROUP BY COALESCE(c.status::TEXT, 'unknown')
  ORDER BY COUNT(*) DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_stock_status_counts(UUID) TO authenticated;
