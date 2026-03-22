-- ============================================================================
-- Fix: total_price column is NOT a generated column (despite original DDL)
-- Recalculate all total_price values from quantity * unit_price
-- Then recalculate order totals
-- ============================================================================

-- Fix service_items total_price
UPDATE public.service_items
SET total_price = quantity * unit_price
WHERE total_price IS DISTINCT FROM (quantity * unit_price);

-- Fix service_parts total_price
UPDATE public.service_parts
SET total_price = quantity * unit_price
WHERE total_price IS DISTINCT FROM (quantity * unit_price);

-- Recalculate order totals from items/parts
UPDATE public.service_orders so
SET
  labor_total = COALESCE(sub.item_total, 0),
  parts_total = COALESCE(sub.part_total, 0),
  total_amount = COALESCE(sub.item_total, 0) + COALESCE(sub.part_total, 0)
FROM (
  SELECT
    o.id,
    (SELECT COALESCE(SUM(total_price), 0) FROM public.service_items WHERE service_order_id = o.id) AS item_total,
    (SELECT COALESCE(SUM(total_price), 0) FROM public.service_parts WHERE service_order_id = o.id) AS part_total
  FROM public.service_orders o
) sub
WHERE so.id = sub.id;
