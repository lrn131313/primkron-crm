-- `get_shared_car` e SECURITY DEFINER și se apelează de oricine are tokenul —
-- adică de fiecare client căruia dealerul îi trimite linkul de prezentare.
-- Printre câmpurile returnate era `price_ron`, care NU e prețul în lei al
-- mașinii: e „Preț Achiziție (RON)", cât a PLĂTIT dealerul pe ea.
--
-- Pagina publică îl afișa discret sub prețul de vânzare, ca și cum ar fi fost
-- echivalentul în lei — deci nici nu arăta a scăpare. Efectul: cumpărătorul
-- vedea marja dealerului înainte de a intra în negociere.
--
-- Se scoate din payload, nu doar din interfață: câmpul ajungea în răspunsul de
-- rețea, vizibil în orice consolă de browser, indiferent ce afișa pagina.
-- Prețul în lei, dacă se dorește vreodată pe pagina publică, se calculează din
-- `list_price` × curs, nu din costul de achiziție.

CREATE OR REPLACE FUNCTION public.get_shared_car(p_token text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      -- `list_price` (EURO) e singurul preț pe care are voie să-l vadă
      -- cumpărătorul. `price_ron` = cost de achiziție — NU se expune.
      'list_price', v_car.list_price,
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
$function$;

comment on function public.get_shared_car(text) is
  'Pagina publică de prezentare a unei mașini. NU expune costuri: `price_ron` (preț de achiziție) și `total_cost` rămân în afara payload-ului — linkul ajunge la cumpărător.';
