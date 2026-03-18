-- ============================================================================
-- Final RPC hardening:
-- 1. reserve_car: remove p_reserved_by, always use auth.uid(), add dealership check
-- 2. unreserve_car: remove 'sold' from allowed statuses, add dealership check
-- 3. promote_waitlist: remove p_reserved_by, add sold check + dealership check
-- ============================================================================

-- 1. reserve_car — use only auth.uid(), add dealership authorization
CREATE OR REPLACE FUNCTION reserve_car(
  p_car_id uuid,
  p_customer_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
BEGIN
  -- Lock the car row and verify it exists
  SELECT status INTO v_status
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found: %', p_car_id;
  END IF;

  -- Dealership authorization: caller must belong to the same dealership as the car
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND dealership_id = (SELECT dealership_id FROM cars WHERE id = p_car_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized for this dealership';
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
  VALUES (p_car_id, p_customer_id, auth.uid());

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = p_customer_id
   WHERE id = p_car_id;
END;
$$;

-- 2. unreserve_car — remove 'sold' from allowed statuses, add dealership check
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
  -- Validate allowed status values (sold removed — selling is a separate flow)
  IF p_new_status NOT IN ('available', 'in_transit', 'sold_pending', 'in_compliance') THEN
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

  -- Dealership authorization
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND dealership_id = (SELECT dealership_id FROM cars WHERE id = p_car_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized for this dealership';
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

-- 3. promote_waitlist — remove p_reserved_by, add sold check + dealership check
CREATE OR REPLACE FUNCTION promote_waitlist(
  p_waitlist_entry_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_id uuid;
  v_customer_id uuid;
  v_car_status text;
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

  -- Lock the car row and get its status
  SELECT status INTO v_car_status
    FROM cars
   WHERE id = v_car_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found: %', v_car_id;
  END IF;

  -- Cannot promote if car is sold
  IF v_car_status = 'sold' THEN
    RAISE EXCEPTION 'Cannot promote: car is sold';
  END IF;

  -- Dealership authorization
  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND dealership_id = (SELECT dealership_id FROM cars WHERE id = v_car_id)
  ) THEN
    RAISE EXCEPTION 'Not authorized for this dealership';
  END IF;

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = v_car_id
     AND released_at IS NULL;

  -- Insert new reservation
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (v_car_id, v_customer_id, auth.uid());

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
