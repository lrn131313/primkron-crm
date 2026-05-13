-- =============================================================================
-- RAPO hotfix — drop pg_catalog. prefix from COALESCE in get_monthly_sales.
--
-- `COALESCE` is a SQL standard expression (sql_value_function), NOT a callable
-- function in pg_catalog. Schema-qualifying it produces:
--   42883: function pg_catalog.coalesce(bigint, integer) does not exist
-- Surfaced live in /rapoarte#dashboard. Other built-ins (count, sum, to_char,
-- date_trunc, generate_series, now) ARE real functions in pg_catalog and the
-- qualified form is fine for them.
-- =============================================================================

DROP FUNCTION IF EXISTS public.get_monthly_sales(UUID);

CREATE OR REPLACE FUNCTION public.get_monthly_sales(p_dealership_id UUID)
RETURNS TABLE (
  month_label TEXT,
  total_sales BIGINT,
  total_revenue NUMERIC
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    pg_catalog.to_char(m.month_start, 'Mon YYYY') AS month_label,
    COALESCE(pg_catalog.count(c.id), 0)::BIGINT AS total_sales,
    COALESCE(pg_catalog.sum(c.sale_price), 0)::NUMERIC AS total_revenue
  FROM pg_catalog.generate_series(
    pg_catalog.date_trunc('month', pg_catalog.now()) - INTERVAL '11 months',
    pg_catalog.date_trunc('month', pg_catalog.now()),
    INTERVAL '1 month'
  ) AS m(month_start)
  LEFT JOIN public.contracts c
    ON c.dealership_id = p_dealership_id
   AND c.deleted_at IS NULL
   AND c.document_type IN ('cvcs', 'cvc_cadru')
   AND c.status = 'signed'
   AND c.signed_date IS NOT NULL
   AND c.signed_date::DATE >= m.month_start::DATE
   AND c.signed_date::DATE <  (m.month_start + INTERVAL '1 month')::DATE
  GROUP BY m.month_start
  ORDER BY m.month_start ASC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_monthly_sales(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.get_monthly_sales(UUID) TO authenticated;
