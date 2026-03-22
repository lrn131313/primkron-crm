-- Rename service order status 'in_progress' → 'in_service'

-- 1. Drop old CHECK constraint first (so UPDATE won't violate it)
ALTER TABLE public.service_orders
  DROP CONSTRAINT IF EXISTS service_orders_status_check;

-- 2. Update existing rows
UPDATE public.service_orders
SET status = 'in_service'
WHERE status = 'in_progress';

-- 3. Add new CHECK constraint
ALTER TABLE public.service_orders
  ADD CONSTRAINT service_orders_status_check
  CHECK (status IN ('scheduled', 'in_service', 'awaiting_parts', 'completed', 'cancelled'));

-- 4. Update RPC to use new status value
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
SET search_path = ''
AS $$
  SELECT
    COUNT(*)::BIGINT AS total_orders,
    COUNT(*) FILTER (WHERE status = 'completed')::BIGINT AS completed_orders,
    COUNT(*) FILTER (WHERE status IN ('scheduled', 'in_service', 'awaiting_parts'))::BIGINT AS active_orders,
    COALESCE(SUM(total_amount) FILTER (WHERE status = 'completed'), 0) AS total_revenue,
    COALESCE(AVG(total_amount) FILTER (WHERE status = 'completed'), 0) AS avg_order_value
  FROM public.service_orders
  WHERE dealership_id = p_dealership_id;
$$;
