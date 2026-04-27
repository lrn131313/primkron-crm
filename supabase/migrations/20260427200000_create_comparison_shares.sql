-- Comparison share links (public, token-based access for buyers without CRM accounts)
-- Mirrors the car_shares pattern; defence-in-depth for INV-54 (cross-tenant leak guard).

CREATE TABLE IF NOT EXISTS public.comparison_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  token TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  car_ids UUID[] NOT NULL CHECK (cardinality(car_ids) = 2),
  is_active BOOLEAN NOT NULL DEFAULT true,
  views_count INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  label TEXT
);

CREATE INDEX IF NOT EXISTS idx_comparison_shares_token
  ON public.comparison_shares(token) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_comparison_shares_dealership
  ON public.comparison_shares(dealership_id);

ALTER TABLE public.comparison_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cmp_select" ON public.comparison_shares FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cmp_insert" ON public.comparison_shares FOR INSERT
  WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cmp_update" ON public.comparison_shares FOR UPDATE
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cmp_delete" ON public.comparison_shares FOR DELETE
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- INSERT-time guard: every car_id MUST belong to the inserting dealership and be live.
-- Prevents an authed insider from crafting a share that references another tenant's cars.
CREATE OR REPLACE FUNCTION public.validate_comparison_share_cars()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INT;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM public.cars
  WHERE id = ANY(NEW.car_ids)
    AND dealership_id = NEW.dealership_id
    AND deleted_at IS NULL;

  IF v_count <> cardinality(NEW.car_ids) THEN
    RAISE EXCEPTION 'comparison_shares.car_ids must reference live cars belonging to dealership %', NEW.dealership_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_comparison_shares_validate_cars
  BEFORE INSERT ON public.comparison_shares
  FOR EACH ROW EXECUTE FUNCTION public.validate_comparison_share_cars();

-- Public RPC: anonymous access via unguessable token. Field whitelist is the sole
-- security boundary — never trust frontend clientMode for hiding sensitive data.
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
  -- Resolve the token (active + not expired) before any side effects
  SELECT id, dealership_id, car_ids, expires_at, label
  INTO v_share
  FROM public.comparison_shares
  WHERE token = p_token
    AND is_active = true
    AND (expires_at IS NULL OR expires_at > now());

  IF v_share.id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Atomic single-statement increment (no race risk on read-heavy public path)
  UPDATE public.comparison_shares
  SET views_count = views_count + 1
  WHERE id = v_share.id;

  -- Whitelisted car payload: re-filter by dealership_id and deleted_at IS NULL
  -- (defence in depth on top of the INSERT trigger). Order preserved per car_ids.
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
        'status', c.status,
        'features', c.features
      ) AS payload
    FROM public.cars c
    WHERE c.id = ANY(v_share.car_ids)
      AND c.dealership_id = v_share.dealership_id
      AND c.deleted_at IS NULL
  ) AS sub;

  -- Public-safe dealership block (no UUID leak, no internal fields)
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
