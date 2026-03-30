-- =============================================================
-- Drop price_eur and exchange_rate from cars table
-- Part of RON/EUR currency cleanup refactor
-- =============================================================

-- 1. Drop trigger that auto-calculates price_ron from price_eur * exchange_rate
DROP TRIGGER IF EXISTS trigger_calculate_price_ron ON cars;

-- 2. Drop the trigger function
DROP FUNCTION IF EXISTS calculate_price_ron();

-- 3. Drop the view that depends on total_cost (which depends on price_eur)
DROP VIEW IF EXISTS active_inventory_with_profit;

-- 4. Drop total_cost GENERATED column (depends on price_ron which came from price_eur)
ALTER TABLE cars DROP COLUMN IF EXISTS total_cost;

-- 5. Drop price_eur column
ALTER TABLE cars DROP COLUMN IF EXISTS price_eur;

-- 6. Drop exchange_rate column
ALTER TABLE cars DROP COLUMN IF EXISTS exchange_rate;

-- 7. Recreate total_cost as GENERATED ALWAYS — same formula minus price_eur/exchange_rate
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

-- 8. Recreate active_inventory_with_profit view (same definition as before)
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

-- 9. Update get_shared_car RPC — remove price_eur from returned JSONB
CREATE OR REPLACE FUNCTION public.get_shared_car(p_token TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_share RECORD;
  v_car RECORD;
  v_dealership RECORD;
  v_result JSON;
BEGIN
  SELECT * INTO v_share FROM car_shares
  WHERE token = p_token AND is_active = true
  AND (expires_at IS NULL OR expires_at > now());

  IF v_share.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE car_shares SET views_count = views_count + 1 WHERE id = v_share.id;

  SELECT * INTO v_car FROM cars WHERE id = v_share.car_id;

  SELECT company_name, phone, email, address, city, county
  INTO v_dealership FROM dealerships WHERE id = v_share.dealership_id;

  v_result := json_build_object(
    'car', json_build_object(
      'id', v_car.id,
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'price_ron', v_car.price_ron,
      'mileage', v_car.mileage,
      'fuel_type', v_car.fuel_type,
      'transmission', v_car.transmission,
      'engine_capacity_cc', v_car.engine_capacity_cc,
      'horsepower', v_car.horsepower,
      'color', v_car.color_exterior,
      'body_type', v_car.body_type,
      'doors', v_car.doors,
      'seats', v_car.seats,
      'drivetrain', v_car.drivetrain,
      'vin', v_car.vin,
      'primary_image_url', v_car.primary_image_url,
      'features', v_car.features,
      'status', v_car.status
    ),
    'dealership', json_build_object(
      'name', v_dealership.company_name,
      'phone', v_dealership.phone,
      'email', v_dealership.email,
      'address', v_dealership.address,
      'city', v_dealership.city,
      'county', v_dealership.county
    )
  );

  RETURN v_result;
END;
$$;
