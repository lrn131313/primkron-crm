-- RPC: Test drive KPI counts (server-side aggregation)
-- Replaces client-side counting that fetched all rows just to count statuses
-- Uses SECURITY INVOKER so RLS on contracts is respected automatically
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
    COUNT(*) FILTER (WHERE COALESCE(status, 'draft') IN ('draft', 'pending'))::BIGINT AS scheduled,
    COUNT(*) FILTER (WHERE status IN ('completed', 'signed'))::BIGINT AS completed,
    COUNT(*) FILTER (WHERE status = 'cancelled')::BIGINT AS cancelled,
    COUNT(*) FILTER (WHERE status = 'no_show')::BIGINT AS no_show
  FROM public.contracts
  WHERE dealership_id = p_dealership_id
    AND document_type = 'test_drive';
$$;
