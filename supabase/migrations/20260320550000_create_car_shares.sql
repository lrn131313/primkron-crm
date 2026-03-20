-- Car share links (public, token-based access)
CREATE TABLE IF NOT EXISTS public.car_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  token TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16), 'hex'),
  is_active BOOLEAN NOT NULL DEFAULT true,
  views_count INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ, -- NULL = never expires
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_car_shares_token ON public.car_shares(token) WHERE is_active = true;
CREATE INDEX idx_car_shares_car ON public.car_shares(car_id);
CREATE INDEX idx_car_shares_dealership ON public.car_shares(dealership_id);

ALTER TABLE public.car_shares ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cs_select" ON public.car_shares FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cs_insert" ON public.car_shares FOR INSERT
  WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cs_update" ON public.car_shares FOR UPDATE
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "cs_delete" ON public.car_shares FOR DELETE
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- Public RPC to get shared car data (no auth required)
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
  -- Find active share
  SELECT * INTO v_share FROM car_shares
  WHERE token = p_token AND is_active = true
  AND (expires_at IS NULL OR expires_at > now());

  IF v_share.id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Increment views
  UPDATE car_shares SET views_count = views_count + 1 WHERE id = v_share.id;

  -- Get car data
  SELECT * INTO v_car FROM cars WHERE id = v_share.car_id;

  -- Get dealership data
  SELECT company_name, phone, email, address, city, county
  INTO v_dealership FROM dealerships WHERE id = v_share.dealership_id;

  -- Build result
  v_result := json_build_object(
    'car', json_build_object(
      'id', v_car.id,
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'price_eur', v_car.price_eur,
      'price_ron', v_car.price_ron,
      'mileage_km', v_car.mileage_km,
      'fuel_type', v_car.fuel_type,
      'transmission', v_car.transmission,
      'engine_size', v_car.engine_size,
      'power_hp', v_car.power_hp,
      'color', v_car.color,
      'body_type', v_car.body_type,
      'doors', v_car.doors,
      'seats', v_car.seats,
      'drive_type', v_car.drive_type,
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

-- Allow anonymous access to the RPC
GRANT EXECUTE ON FUNCTION public.get_shared_car(TEXT) TO anon;
