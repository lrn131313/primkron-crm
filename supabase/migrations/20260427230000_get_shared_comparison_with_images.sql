-- Extend get_shared_comparison to also return per-car image gallery from car_images table.
-- car_images bucket is public (per migration 20260203195628), so URLs can be served to anon.

CREATE OR REPLACE FUNCTION public.get_shared_comparison(p_token TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share RECORD;
  v_dealership RECORD;
  v_cars JSON;
BEGIN
  SELECT id, dealership_id, car_ids, expires_at, label
  INTO v_share
  FROM public.comparison_shares
  WHERE token = p_token
    AND is_active = true
    AND (expires_at IS NULL OR expires_at > now());

  IF v_share.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.comparison_shares
  SET views_count = views_count + 1
  WHERE id = v_share.id;

  SELECT json_agg(sub.payload ORDER BY sub.pos) INTO v_cars
  FROM (
    SELECT
      array_position(v_share.car_ids, c.id) AS pos,
      json_build_object(
        'id', c.id,
        'make', c.make,
        'model', c.model,
        'year', c.year,
        'trim', c.trim,
        'list_price', c.list_price,
        'vat_deductible', c.vat_deductible,
        'negotiable', c.negotiable,
        'horsepower', c.horsepower,
        'engine_capacity_cc', c.engine_capacity_cc,
        'engine', c.engine,
        'fuel_type', c.fuel_type,
        'fuel_economy', c.fuel_economy,
        'transmission', c.transmission,
        'drivetrain', c.drivetrain,
        'co2_emissions', c.co2_emissions,
        'emission_standard', c.emission_standard,
        'body_type', c.body_type,
        'doors', c.doors,
        'seats', c.seats,
        'color_exterior', c.color_exterior,
        'color_interior', c.color_interior,
        'color_type', c.color_type,
        'mileage', c.mileage,
        'vehicle_condition', c.vehicle_condition,
        'first_registration_date', c.first_registration_date,
        'first_owner', c.first_owner,
        'no_accident', c.no_accident,
        'service_book', c.service_book,
        'right_hand_drive', c.right_hand_drive,
        'tuning', c.tuning,
        'warranty_date', c.warranty_date,
        'warranty_km', c.warranty_km,
        'itp_expiry_date', c.itp_expiry_date,
        'rca_expiry_date', c.rca_expiry_date,
        'registered_in_romania', c.registered_in_romania,
        'country_of_origin', c.country_of_origin,
        'generation', c.generation,
        'primary_image_url', c.primary_image_url,
        'features', c.features,
        'images', COALESCE((
          SELECT json_agg(ci.image_url ORDER BY ci.is_primary DESC NULLS LAST, ci.display_order ASC NULLS LAST, ci.created_at ASC)
          FROM public.car_images ci
          WHERE ci.car_id = c.id
            AND ci.dealership_id = v_share.dealership_id
        ), '[]'::JSON)
      ) AS payload
    FROM public.cars c
    WHERE c.id = ANY(v_share.car_ids)
      AND c.dealership_id = v_share.dealership_id
      AND c.deleted_at IS NULL
  ) AS sub;

  SELECT company_name, phone, email
  INTO v_dealership
  FROM public.dealerships
  WHERE id = v_share.dealership_id;

  RETURN json_build_object(
    'cars', COALESCE(v_cars, '[]'::JSON),
    'dealership', json_build_object(
      'name', v_dealership.company_name,
      'phone', v_dealership.phone,
      'email', v_dealership.email
    ),
    'expires_at', v_share.expires_at,
    'label', v_share.label
  );
END;
$$;

-- Re-grant in case of re-create
GRANT EXECUTE ON FUNCTION public.get_shared_comparison(TEXT) TO anon, authenticated;
