-- ============================================================================
-- Fix: recalculate all service_orders totals from items/parts
-- Fixes stale total_amount=0 when labor_total and parts_total have values
-- ============================================================================

UPDATE public.service_orders so
SET
  labor_total = COALESCE(items.total, 0),
  parts_total = COALESCE(parts.total, 0),
  total_amount = COALESCE(items.total, 0) + COALESCE(parts.total, 0)
FROM (
  SELECT service_order_id, SUM(total_price) AS total
  FROM public.service_items
  GROUP BY service_order_id
) items
FULL OUTER JOIN (
  SELECT service_order_id, SUM(total_price) AS total
  FROM public.service_parts
  GROUP BY service_order_id
) parts ON items.service_order_id = parts.service_order_id
WHERE so.id = COALESCE(items.service_order_id, parts.service_order_id);

-- Also fix orders that have no items AND no parts but non-zero totals
UPDATE public.service_orders
SET labor_total = 0, parts_total = 0, total_amount = 0
WHERE id NOT IN (
  SELECT DISTINCT service_order_id FROM public.service_items
  UNION
  SELECT DISTINCT service_order_id FROM public.service_parts
)
AND (labor_total != 0 OR parts_total != 0 OR total_amount != 0);
