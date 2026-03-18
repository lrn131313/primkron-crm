CREATE OR REPLACE FUNCTION public.update_reservation_customer(
  p_reservation_id uuid,
  p_customer_id uuid DEFAULT NULL,
  p_car_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_reservation car_reservations%ROWTYPE;
BEGIN
  -- Get user's dealership
  SELECT dealership_id INTO v_dealership_id
  FROM profiles WHERE id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User not associated with a dealership';
  END IF;

  -- Lock and fetch the reservation
  SELECT * INTO v_reservation
  FROM car_reservations
  WHERE id = p_reservation_id
    AND released_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found or already released';
  END IF;

  -- Verify car belongs to user's dealership
  PERFORM 1 FROM cars
  WHERE id = v_reservation.car_id
    AND dealership_id = v_dealership_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unauthorized: car belongs to another dealership';
  END IF;

  -- Update reservation customer
  UPDATE car_reservations
  SET customer_id = p_customer_id
  WHERE id = p_reservation_id
    AND released_at IS NULL;

  -- Update car sold_to to match
  UPDATE cars
  SET sold_to = p_customer_id
  WHERE id = COALESCE(p_car_id, v_reservation.car_id);
END;
$$;
