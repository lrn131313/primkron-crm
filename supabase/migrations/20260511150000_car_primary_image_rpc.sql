-- =============================================================================
-- CARS-IMG-CRIT-1 — atomic set_car_primary_image RPC.
--
-- Previous code (src/hooks/useCarImages.ts:setPrimaryMutation) ran 4 separate
-- network calls:
--   1. UPDATE car_images SET is_primary=false WHERE car_id=?
--   2. UPDATE car_images SET is_primary=true WHERE id=?
--   3. SELECT image_url FROM car_images WHERE id=?
--   4. UPDATE cars SET primary_image_url=? WHERE id=?
--
-- Any network hiccup between steps left the data inconsistent (zero or
-- multiple primaries; cars.primary_image_url out of sync with the actual
-- is_primary row).
--
-- This RPC collapses all four into a single transaction. INV-54 tenant gate
-- via auth.uid() → profiles.dealership_id, with saas_admin bypass for
-- migration tooling.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.set_car_primary_image(
  p_car_id UUID,
  p_image_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_car_dealership_id UUID;
  v_image_url TEXT;
  v_image_car_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  -- Tenant gate on the car.
  SELECT dealership_id INTO v_car_dealership_id
  FROM public.cars WHERE id = p_car_id FOR UPDATE;

  IF v_car_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_car_dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(v_user_id) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  -- Image must exist and belong to the same car (consistency check).
  SELECT image_url, car_id INTO v_image_url, v_image_car_id
  FROM public.car_images WHERE id = p_image_id;

  IF v_image_url IS NULL THEN
    RAISE EXCEPTION 'Image not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_image_car_id <> p_car_id THEN
    RAISE EXCEPTION 'Image does not belong to this car' USING ERRCODE = '23503';
  END IF;

  -- All four mutations inside the same transaction.
  UPDATE public.car_images SET is_primary = false WHERE car_id = p_car_id;
  UPDATE public.car_images SET is_primary = true  WHERE id = p_image_id;
  UPDATE public.cars       SET primary_image_url = v_image_url WHERE id = p_car_id;

  RETURN jsonb_build_object(
    'car_id', p_car_id,
    'image_id', p_image_id,
    'image_url', v_image_url
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_car_primary_image(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_car_primary_image(UUID, UUID) TO authenticated;

COMMENT ON FUNCTION public.set_car_primary_image(UUID, UUID) IS
  'CARS-IMG-CRIT-1: atomic primary-image change. Unsets all primaries on the car, sets the chosen one, and syncs cars.primary_image_url in a single transaction. Tenant-gated (INV-54).';

NOTIFY pgrst, 'reload schema';

COMMIT;
