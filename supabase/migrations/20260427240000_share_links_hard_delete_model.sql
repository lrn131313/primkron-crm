-- Hard-delete model for share links (car_shares + comparison_shares).
-- - Drop is_active soft-delete column on both tables; revoke = DELETE row
-- - 14-day default expires_at on both
-- - pg_cron daily cleanup deletes any row past expires_at
-- - RPCs no longer filter on is_active

-- 1. Update get_shared_car RPC (drop is_active check)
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
      'tuning', v_car.tuning,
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
    'expires_at', v_share.expires_at
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_shared_car(TEXT) TO anon, authenticated;

-- 2. Update get_shared_comparison RPC (drop is_active check)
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

GRANT EXECUTE ON FUNCTION public.get_shared_comparison(TEXT) TO anon, authenticated;

-- 3. Drop is_active columns + dependent indexes
DROP INDEX IF EXISTS public.idx_car_shares_token;
DROP INDEX IF EXISTS public.idx_comparison_shares_token;

ALTER TABLE public.car_shares DROP COLUMN IF EXISTS is_active;
ALTER TABLE public.comparison_shares DROP COLUMN IF EXISTS is_active;

-- Recreate non-partial token indexes (UNIQUE already covers it but explicit is fine)
CREATE INDEX IF NOT EXISTS idx_car_shares_expires_at ON public.car_shares(expires_at);
CREATE INDEX IF NOT EXISTS idx_comparison_shares_expires_at ON public.comparison_shares(expires_at);

-- 4. Set 14-day default expires_at on both tables
ALTER TABLE public.car_shares
  ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '14 days');

ALTER TABLE public.comparison_shares
  ALTER COLUMN expires_at SET DEFAULT (now() + INTERVAL '14 days');

-- 5. pg_cron — daily hard-delete of expired share rows (runs at 02:30 UTC)
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;

-- Idempotent unschedule (in case of re-run)
DO $$
DECLARE
  v_jobid BIGINT;
BEGIN
  FOR v_jobid IN
    SELECT jobid FROM cron.job WHERE jobname IN ('share_links_cleanup_cars', 'share_links_cleanup_comparisons')
  LOOP
    PERFORM cron.unschedule(v_jobid);
  END LOOP;
END $$;

SELECT cron.schedule(
  'share_links_cleanup_cars',
  '30 2 * * *',
  $$DELETE FROM public.car_shares WHERE expires_at IS NOT NULL AND expires_at < now();$$
);

SELECT cron.schedule(
  'share_links_cleanup_comparisons',
  '30 2 * * *',
  $$DELETE FROM public.comparison_shares WHERE expires_at IS NOT NULL AND expires_at < now();$$
);
