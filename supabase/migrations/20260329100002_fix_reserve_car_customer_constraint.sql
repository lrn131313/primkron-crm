-- Fix: reserve_car must release existing customer reservation before creating new one
-- The unique index idx_car_reservations_unique_active_customer prevents a customer
-- from having multiple active reservations. The RPC must release any existing
-- reservation the customer has (on any car) before creating a new one.

CREATE OR REPLACE FUNCTION reserve_car(
  p_car_id uuid,
  p_customer_id uuid DEFAULT NULL,
  p_reservation_type text DEFAULT 'temporary',
  p_deposit_amount numeric DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_status text;
  v_old_car_id uuid;
BEGIN
  -- Validate reservation_type
  IF p_reservation_type NOT IN ('temporary', 'deposit') THEN
    RAISE EXCEPTION 'Invalid reservation type: %', p_reservation_type;
  END IF;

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

  -- Release any existing active reservation on this car (by anyone)
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

  -- Release any existing active reservation by this customer (on any car)
  -- to satisfy idx_car_reservations_unique_active_customer constraint
  IF p_customer_id IS NOT NULL THEN
    FOR v_old_car_id IN
      SELECT cr.car_id FROM car_reservations cr
       WHERE cr.customer_id = p_customer_id
         AND cr.released_at IS NULL
         FOR UPDATE
    LOOP
      -- Release the old reservation
      UPDATE car_reservations
         SET released_at = now(),
             release_reason = 'replaced'
       WHERE customer_id = p_customer_id
         AND released_at IS NULL;

      -- Reset the old car status back to available
      UPDATE cars
         SET status = 'available',
             sold_to = NULL
       WHERE id = v_old_car_id
         AND status = 'reserved';
    END LOOP;
  END IF;

  -- Insert new reservation with type + expiration
  INSERT INTO car_reservations (car_id, customer_id, reserved_by, reservation_type, expires_at, deposit_amount)
  VALUES (
    p_car_id,
    p_customer_id,
    auth.uid(),
    p_reservation_type,
    CASE WHEN p_reservation_type = 'temporary' THEN now() + interval '48 hours' ELSE NULL END,
    CASE WHEN p_reservation_type = 'deposit' THEN p_deposit_amount ELSE NULL END
  );

  -- Update car status
  UPDATE cars
     SET status = 'reserved',
         sold_to = p_customer_id
   WHERE id = p_car_id;
END;
$$;
