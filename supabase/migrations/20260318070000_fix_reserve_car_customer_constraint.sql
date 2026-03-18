-- Fix reserve_car RPC to release existing customer reservations before inserting.
-- The unique constraint idx_car_reservations_unique_active_customer prevents
-- a customer from having multiple active reservations. The RPC must release
-- any existing reservation the customer has before creating a new one.
-- Also adds: auth check, status validation, proper row locking.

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
  v_dealership_id uuid;
  v_caller_dealership uuid;
BEGIN
  -- Auth check: caller must be authenticated
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Lock the car row and get status + dealership
  SELECT status, dealership_id INTO v_status, v_dealership_id
    FROM cars
   WHERE id = p_car_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Car not found';
  END IF;

  -- Verify caller belongs to the same dealership
  SELECT dealership_id INTO v_caller_dealership
    FROM profiles
   WHERE id = auth.uid();

  IF v_caller_dealership IS NULL OR v_caller_dealership != v_dealership_id THEN
    RAISE EXCEPTION 'Unauthorized: not in same dealership';
  END IF;

  -- Validate car status — only allow reservation for eligible statuses
  IF v_status NOT IN ('available', 'reserved', 'in_transit', 'in_compliance') THEN
    RAISE EXCEPTION 'Car cannot be reserved in status %', v_status;
  END IF;

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

  -- Release any existing active reservation by this customer (on other cars)
  -- to satisfy idx_car_reservations_unique_active_customer constraint
  IF p_customer_id IS NOT NULL THEN
    -- Lock the old cars first to prevent concurrent modifications
    PERFORM id FROM cars
      WHERE id IN (
        SELECT car_id FROM car_reservations
         WHERE customer_id = p_customer_id
           AND released_at IS NULL
           AND car_id != p_car_id
      )
      FOR UPDATE;

    -- Reset the old car's status back to available
    UPDATE cars
       SET status = 'available',
           sold_to = NULL
     WHERE id IN (
       SELECT car_id FROM car_reservations
        WHERE customer_id = p_customer_id
          AND released_at IS NULL
          AND car_id != p_car_id
     );

    UPDATE car_reservations
       SET released_at = now(),
           release_reason = 'replaced'
     WHERE customer_id = p_customer_id
       AND released_at IS NULL
       AND car_id != p_car_id;
  END IF;

  -- Insert new reservation
  INSERT INTO car_reservations (car_id, customer_id, reserved_by)
  VALUES (p_car_id, p_customer_id, COALESCE(p_reserved_by, auth.uid()));

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = p_customer_id
   WHERE id = p_car_id;
END;
$$;

-- Partial unique index: one active test-drive per car (backend enforcement)
CREATE UNIQUE INDEX IF NOT EXISTS idx_test_drives_one_active_per_car
  ON test_drives (car_id)
  WHERE status = 'in_progress';

-- Index for reservation cleanup queries (performance)
CREATE INDEX IF NOT EXISTS idx_car_reservations_customer_active
  ON car_reservations (customer_id)
  WHERE released_at IS NULL;
