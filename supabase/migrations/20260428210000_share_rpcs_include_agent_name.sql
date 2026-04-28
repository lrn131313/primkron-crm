-- Extend get_shared_car and get_shared_comparison RPCs with the share creator's
-- display name. Anon SSR + viewer page show "Recomandat de {full_name}" on the
-- public share. Strict whitelist: only full_name is returned — no email, phone,
-- role, dealership_id, avatar_url, or auth.users metadata is leaked.
--
-- Lookup: share.created_by (auth.users.id) -> profiles.id -> full_name.
-- If the agent has been deleted or full_name is NULL, agent stays NULL in payload
-- and the UI falls back to the dealership block.

DROP FUNCTION IF EXISTS public.get_shared_car(text);
DROP FUNCTION IF EXISTS public.get_shared_comparison(text);

CREATE OR REPLACE FUNCTION public.get_shared_car(p_token TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share RECORD;
  v_car RECORD;
  v_dealership RECORD;
  v_agent_name TEXT;
  v_result JSON;
BEGIN
  SELECT * INTO v_share FROM public.car_shares
  WHERE token = p_token
    AND (expires_at IS NULL OR expires_at > now());

  IF v_share.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.car_shares SET views_count = views_count + 1 WHERE id = v_share.id;

  SELECT * INTO v_car FROM public.cars
  WHERE id = v_share.car_id
    AND dealership_id = v_share.dealership_id
    AND deleted_at IS NULL;

  IF v_car.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT company_name, phone, email, address, city, county
  INTO v_dealership FROM public.dealerships WHERE id = v_share.dealership_id;

  SELECT full_name INTO v_agent_name
  FROM public.profiles
  WHERE id = v_share.created_by
    AND dealership_id = v_share.dealership_id;

  v_result := json_build_object(
    'car', json_build_object(
      'id', v_car.id,
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'trim', v_car.trim,
      'list_price', v_car.list_price,
      'price_ron', v_car.price_ron,
      'mileage', v_car.mileage,
      'fuel_type', v_car.fuel_type,
      'fuel_economy', v_car.fuel_economy,
      'transmission', v_car.transmission,
      'engine_capacity_cc', v_car.engine_capacity_cc,
      'horsepower', v_car.horsepower,
      'engine', v_car.engine,
      'color_exterior', v_car.color_exterior,
      'color_interior', v_car.color_interior,
      'body_type', v_car.body_type,
      'doors', v_car.doors,
      'seats', v_car.seats,
      'drivetrain', v_car.drivetrain,
      'co2_emissions', v_car.co2_emissions,
      'emission_standard', v_car.emission_standard,
      'mileage_unit', NULL,
      'vehicle_condition', v_car.vehicle_condition,
      'first_registration_date', v_car.first_registration_date,
      'first_owner', v_car.first_owner,
      'no_accident', v_car.no_accident,
      'service_book', v_car.service_book,
      'right_hand_drive', v_car.right_hand_drive,
      'warranty_date', v_car.warranty_date,
      'warranty_km', v_car.warranty_km,
      'itp_expiry_date', v_car.itp_expiry_date,
      'rca_expiry_date', v_car.rca_expiry_date,
      'registered_in_romania', v_car.registered_in_romania,
      'country_of_origin', v_car.country_of_origin,
      'generation', v_car.generation,
      'primary_image_url', v_car.primary_image_url,
      'features', v_car.features,
      'images', COALESCE((
        SELECT json_agg(ci.image_url ORDER BY ci.is_primary DESC NULLS LAST, ci.display_order ASC NULLS LAST, ci.created_at ASC)
        FROM public.car_images ci
        WHERE ci.car_id = v_car.id
          AND ci.dealership_id = v_share.dealership_id
      ), '[]'::JSON)
    ),
    'dealership', json_build_object(
      'name', v_dealership.company_name,
      'phone', v_dealership.phone,
      'email', v_dealership.email,
      'address', v_dealership.address,
      'city', v_dealership.city,
      'county', v_dealership.county
    ),
    'agent', CASE
      WHEN v_agent_name IS NOT NULL AND length(trim(v_agent_name)) > 0
      THEN json_build_object('full_name', v_agent_name)
      ELSE NULL
    END,
    'expires_at', v_share.expires_at
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_car(TEXT) TO anon, authenticated;


CREATE OR REPLACE FUNCTION public.get_shared_comparison(p_token TEXT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_share RECORD;
  v_dealership RECORD;
  v_agent_name TEXT;
  v_cars JSON;
BEGIN
  SELECT id, dealership_id, car_ids, expires_at, label, created_by
  INTO v_share
  FROM public.comparison_shares
  WHERE token = p_token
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

  SELECT full_name INTO v_agent_name
  FROM public.profiles
  WHERE id = v_share.created_by
    AND dealership_id = v_share.dealership_id;

  RETURN json_build_object(
    'cars', COALESCE(v_cars, '[]'::JSON),
    'dealership', json_build_object(
      'name', v_dealership.company_name,
      'phone', v_dealership.phone,
      'email', v_dealership.email
    ),
    'agent', CASE
      WHEN v_agent_name IS NOT NULL AND length(trim(v_agent_name)) > 0
      THEN json_build_object('full_name', v_agent_name)
      ELSE NULL
    END,
    'expires_at', v_share.expires_at,
    'label', v_share.label
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_comparison(TEXT) TO anon, authenticated;
