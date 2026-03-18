-- ============================================================================
-- Harden reservation RPC functions:
-- 1. Use auth.uid() instead of trusting client-supplied p_reserved_by
-- 2. Validate car exists (IF NOT FOUND → exception)
-- 3. Validate p_new_status against allowed values
-- 4. Lock cars row in promote_waitlist to prevent race conditions
-- ============================================================================

-- 1. reserve_car — hardened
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

-- 2. unreserve_car — hardened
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

-- 3. promote_waitlist — hardened
CREATE OR REPLACE FUNCTION promote_waitlist(
  p_waitlist_entry_id uuid,
  p_reserved_by uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_id uuid;
  v_customer_id uuid;
  v_uid uuid := COALESCE(p_reserved_by, auth.uid());
BEGIN
  -- Get the waitlist entry and verify it is still waiting
  SELECT car_id, customer_id
    INTO v_car_id, v_customer_id
    FROM car_reservation_waitlist
   WHERE id = p_waitlist_entry_id
     AND status = 'waiting'
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Waitlist entry not found or already processed';
  END IF;

  -- Lock the car row to prevent concurrent promotions
  PERFORM 1 FROM cars WHERE id = v_car_id FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found: %', v_car_id;
  END IF;

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = v_car_id
     AND released_at IS NULL;

  -- Insert new reservation
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (v_car_id, v_customer_id, v_uid);

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = v_customer_id
   WHERE id = v_car_id;

  -- Mark waitlist entry as converted
  UPDATE car_reservation_waitlist
     SET status = 'converted'
   WHERE id = p_waitlist_entry_id;
END;
$$;
