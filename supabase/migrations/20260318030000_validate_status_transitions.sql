-- ============================================================================
-- Add status transition validation to reservation RPCs:
-- 1. reserve_car: reject reserving a car that is already 'sold'
-- 2. unreserve_car: reject unreserving a car that is not 'reserved'
-- ============================================================================

-- 1. reserve_car — add sold check
CREATE OR REPLACE FUNCTION reserve_car(
  p_car_id uuid,
  p_customer_id uuid DEFAULT NULL,
  p_reserved_by uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_uid uuid := COALESCE(p_reserved_by, auth.uid());
BEGIN
  -- Lock the car row and verify it exists
  SELECT status INTO v_status
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found: %', p_car_id;
  END IF;

  -- Cannot reserve a sold car
  IF v_status = 'sold' THEN
    RAISE EXCEPTION 'Cannot reserve a sold car';
  END IF;

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

  -- Insert new reservation using auth.uid() as reserved_by
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (p_car_id, p_customer_id, v_uid);

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = p_customer_id
   WHERE id = p_car_id;
END;
$$;

-- 2. unreserve_car — add reserved check
CREATE OR REPLACE FUNCTION unreserve_car(
  p_car_id uuid,
  p_new_status text DEFAULT 'available'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  -- Validate allowed status values
  IF p_new_status NOT IN ('available', 'sold', 'in_transit', 'sold_pending', 'in_compliance') THEN
    RAISE EXCEPTION 'Invalid status: %', p_new_status;
  END IF;

  -- Lock the car row and verify it exists
  SELECT status INTO v_status
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found: %', p_car_id;
  END IF;

  -- Car must be currently reserved
  IF v_status <> 'reserved' THEN
    RAISE EXCEPTION 'Car is not currently reserved';
  END IF;

  -- Release ALL active reservations
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'cancelled'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

  -- Reset car status
  UPDATE cars
     SET status = p_new_status,
         sold_to = NULL
   WHERE id = p_car_id;
END;
$$;
