-- Fix get_shared_car RPC to use correct column names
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
      'price_eur', v_car.price_eur,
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
