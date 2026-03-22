-- RPC: get_top_brands_sold
-- Returns top 10 most sold car brands for a dealership (all time)
-- Used by TopBrandsChart dashboard component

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

-- Grant access
GRANT EXECUTE ON FUNCTION public.get_top_brands_sold(UUID) TO authenticated;
