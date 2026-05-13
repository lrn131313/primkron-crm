-- =============================================================================
-- RAPO-S1 + RAPO-S2 + RAPO-P1 + RAPO-P2 — Rapoarte audit 2026-05-13.
--
-- Hardens the two SECURITY DEFINER RPCs consumed by the Rapoarte module:
--   * public.get_monthly_sales(uuid)
--   * public.get_top_brands_sold(uuid)
--
-- Same vector class we patched in:
--   * Messages (MSG-SQL-1, migration 20260429211800)
--   * Customer dedup (CUST-S1/S3, migration 20260430110000)
--
-- ── RAPO-S1 / RAPO-S2 — search_path hijack hardening ────────────────────────
--   Both functions previously declared `SET search_path = public`. That pins
--   user schema visibility but pg_temp is implicit-FIRST — an authenticated
--   user (Supabase's `authenticated` role can create temp tables) could
--   shadow `profiles` / `user_roles` with malicious temp objects and bypass
--   the dealership gate. Bare relation references (`profiles`,
--   `user_roles`, `contracts`, `cars`) made that practical.
--
--   Fix:
--     * `SET search_path = public, pg_temp` — pg_temp explicit AND LAST.
--     * Schema-qualify every reference (`public.profiles`,
--       `public.user_roles`, `public.contracts`, `public.cars`,
--       `pg_catalog.*` for built-ins).
--
-- ── RAPO-P1 — non-SARGable date predicate ───────────────────────────────────
--   The original `get_monthly_sales` joined contracts with
--     `DATE_TRUNC('month', c.signed_date::DATE) = m.month_start`.
--   This wraps `signed_date` in two functions, defeating any btree index on
--   it. Rewriting to a range predicate
--     `c.signed_date >= m.month_start AND c.signed_date < m.month_start + INTERVAL '1 month'`
--   produces identical buckets but lets Postgres pick a `signed_date` index.
--
-- ── RAPO-P2 — REVOKE EXECUTE FROM PUBLIC before GRANT ───────────────────────
--   `CREATE OR REPLACE FUNCTION` resets the function's ACL only if we GRANT;
--   Postgres' default for FUNCTION is to grant EXECUTE to PUBLIC. We need to
--   explicitly REVOKE that so only `authenticated` can call.
--
-- Function signatures, return shapes and behaviour are otherwise byte-for-byte
-- identical to the active version (migration 20260428260000). Same RPC
-- contract → no caller (`useReportData.ts`) changes required. `get_top_brands_sold`
-- is purely cosmetic (no `signed_date` predicate → no SARGable-rewrite needed).
-- `get_dealership_stats` is intentionally NOT touched in this migration: it
-- has the same anti-pattern but is consumed by Admin / Dashboard outside the
-- Rapoarte scope of this audit. Flagged for cross-module follow-up.
-- =============================================================================

-- ── 1. get_monthly_sales (RAPO-S1 + RAPO-P1) ────────────────────────────────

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
  -- Tenant isolation: caller must belong to dealership or be saas_admin.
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
    pg_catalog.coalesce(pg_catalog.count(c.id), 0)::BIGINT AS total_sales,
    pg_catalog.coalesce(pg_catalog.sum(c.sale_price), 0)::NUMERIC AS total_revenue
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
   -- RAPO-P1: SARGable range form so an index on signed_date can be used.
   AND c.signed_date::DATE >= m.month_start::DATE
   AND c.signed_date::DATE <  (m.month_start + INTERVAL '1 month')::DATE
  GROUP BY m.month_start
  ORDER BY m.month_start ASC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_monthly_sales(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.get_monthly_sales(UUID) TO authenticated;

-- ── 2. get_top_brands_sold (RAPO-S2) ────────────────────────────────────────

DROP FUNCTION IF EXISTS public.get_top_brands_sold(UUID);

CREATE OR REPLACE FUNCTION public.get_top_brands_sold(p_dealership_id UUID)
RETURNS TABLE (
  brand TEXT,
  sold_count BIGINT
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
    c.make AS brand,
    pg_catalog.count(*)::BIGINT AS sold_count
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

REVOKE EXECUTE ON FUNCTION public.get_top_brands_sold(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.get_top_brands_sold(UUID) TO authenticated;
