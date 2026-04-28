-- =====================================================
-- Top Mărci → inventory-based + soft-delete filters on sales RPCs
-- =====================================================
-- 1) get_top_brands_sold: switch source from contracts to cars.
--    Per product call: "Top Mărci" must mirror what the user sees in
--    Inventar/StockStatusChart — i.e. cars currently marked Vândut,
--    grouped by make. Contracts as the source caused two confusions:
--      a) numbers diverged from the inventory view the user is looking at
--      b) a single car re-sold counted twice (one row per contract)
--    Trade-off accepted: cars purged from inventory disappear from the
--    metric. If a "this year" window is needed later, we'll add cars.sold_at.
--
-- 2) get_monthly_sales + get_dealership_stats: add c.deleted_at IS NULL.
--    These remain contract-driven (need signed_date for the time series /
--    revenue) but were inflating with soft-deleted contracts — same family
--    as the AdminDashboard cars-count bug.
-- =====================================================

-- ────────── 1. get_top_brands_sold (inventory) ──────────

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
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) AND NOT EXISTS (
    SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
  SELECT
    c.make AS brand,
    COUNT(*)::BIGINT AS sold_count
  FROM public.cars c
  WHERE c.dealership_id = p_dealership_id
    AND c.deleted_at IS NULL
    AND c.status = 'sold'
    AND c.make IS NOT NULL
  GROUP BY c.make
  ORDER BY sold_count DESC
  LIMIT 10;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_top_brands_sold(UUID) TO authenticated;

-- ────────── 2. get_monthly_sales (add deleted_at filter) ──────────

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
    AND c.deleted_at IS NULL
    AND c.document_type IN ('cvcs', 'cvc_cadru')
    AND c.status = 'signed'
    AND c.signed_date IS NOT NULL
    AND DATE_TRUNC('month', c.signed_date::DATE) = m.month_start
  GROUP BY m.month_start
  ORDER BY m.month_start ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_monthly_sales(UUID) TO authenticated;

-- ────────── 3. get_dealership_stats (add deleted_at filter on revenue) ──────────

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
        AND deleted_at IS NULL
        AND stage NOT IN ('castigat', 'pierdut')
    ) AS active_deals,

    (SELECT COALESCE(sum(sale_price), 0) FROM public.contracts
      WHERE dealership_id = p_dealership_id
        AND deleted_at IS NULL
        AND status = 'signed'
    ) AS total_revenue;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_dealership_stats(UUID) TO authenticated;
