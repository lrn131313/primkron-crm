-- Add 10 new cost columns to cars table
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS cost_buyer_commission DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_ad_platform DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_tv DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_rar DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_temp_plates DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_rca DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_warranty DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_sale_commission DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_other_2 DECIMAL(10, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_other_3 DECIMAL(10, 2) DEFAULT 0;

-- Drop dependent view before dropping total_cost column
DROP VIEW IF EXISTS active_inventory_with_profit;

-- Recreate total_cost generated column to include all cost fields
ALTER TABLE cars DROP COLUMN IF EXISTS total_cost;
ALTER TABLE cars ADD COLUMN total_cost DECIMAL(10, 2) GENERATED ALWAYS AS (
  COALESCE(price_ron, 0) +
  COALESCE(cost_transport, 0) +
  COALESCE(cost_detailing, 0) +
  COALESCE(cost_tires, 0) +
  COALESCE(cost_maintenance, 0) +
  COALESCE(cost_reconditioning, 0) +
  COALESCE(cost_other, 0) +
  COALESCE(cost_buyer_commission, 0) +
  COALESCE(cost_ad_platform, 0) +
  COALESCE(cost_tv, 0) +
  COALESCE(cost_rar, 0) +
  COALESCE(cost_temp_plates, 0) +
  COALESCE(cost_rca, 0) +
  COALESCE(cost_warranty, 0) +
  COALESCE(cost_sale_commission, 0) +
  COALESCE(cost_other_2, 0) +
  COALESCE(cost_other_3, 0)
) STORED;

-- Recreate the view with the new total_cost column
CREATE VIEW active_inventory_with_profit
WITH (security_invoker = true) AS
SELECT
  c.id,
  c.dealership_id,
  c.vin,
  c.stock_number,
  c.make,
  c.model,
  c.year,
  c.status,
  c.list_price,
  c.total_cost,
  (c.list_price - COALESCE(c.total_cost, 0)) AS potential_profit,
  CASE
    WHEN COALESCE(c.total_cost, 0) > 0 THEN ROUND(((c.list_price - c.total_cost) / c.total_cost * 100), 2)
    ELSE 0
  END AS profit_margin_percentage,
  c.created_at,
  EXTRACT(DAY FROM (NOW() - c.created_at))::INTEGER AS days_in_inventory
FROM cars c
WHERE c.status != 'sold' AND c.deleted_at IS NULL;
