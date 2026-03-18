-- Atomic RPC functions for car reservation operations.
-- These ensure that status changes, reservation inserts, and waitlist
-- promotions all happen within a single transaction so no race conditions
-- can leave the data in an inconsistent state.

-- 1. reserve_car — atomically reserve a car for a customer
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
BEGIN
  -- Lock the car row to prevent concurrent modifications
  SELECT status INTO v_status
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

  -- Insert new reservation
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (p_car_id, p_customer_id, p_reserved_by);

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = p_customer_id
   WHERE id = p_car_id;
END;
$$;

-- 2. unreserve_car — atomically release all reservations and reset car status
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
  -- Lock the car row to prevent concurrent modifications
  SELECT status INTO v_status
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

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

-- 3. promote_waitlist — atomically convert a waitlist entry into an active reservation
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

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = v_car_id
     AND released_at IS NULL;

  -- Insert new reservation
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (v_car_id, v_customer_id, p_reserved_by);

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
