-- RPC: Service stats for reports (extracted from reports branch)
-- Uses SECURITY INVOKER so RLS on service_orders is respected automatically
CREATE OR REPLACE FUNCTION public.get_service_stats(p_dealership_id UUID)
RETURNS TABLE(
  total_orders BIGINT,
  completed_orders BIGINT,
  active_orders BIGINT,
  total_revenue DECIMAL,
  avg_order_value DECIMAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COUNT(*)::BIGINT AS total_orders,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT AS completed_orders,
    COUNT(*) FILTER (WHERE status IN ('scheduled', 'in_progress', 'awaiting_parts'))::BIGINT AS active_orders,
    COALESCE(SUM(total_amount) FILTER (WHERE status = 'completed'), 0) AS total_revenue,
    COALESCE(AVG(total_amount) FILTER (WHERE status = 'completed'), 0) AS avg_order_value
  FROM public.service_orders
  WHERE dealership_id = p_dealership_id;
$$;
