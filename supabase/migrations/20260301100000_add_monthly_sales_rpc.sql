-- RPC: get_monthly_sales
-- Returns monthly sales count and revenue for the last 12 months (including months with 0 sales)
-- Used by SalesTrendChart dashboard component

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

-- Grant access
GRANT EXECUTE ON FUNCTION public.get_monthly_sales(UUID) TO authenticated;
