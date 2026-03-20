-- ============================================================================
-- Reservation expiration: 48h auto-expire for temporary reservations + deposit type
-- 1. Add columns: reservation_type, expires_at, deposit_amount
-- 2. Update release_reason CHECK to include 'expired'
-- 3. Add partial index for finding expired reservations
-- 4. Add 'reservation_expired' notification type
-- 5. Create expire_car_reservations() RPC for pg_cron
-- 6. Update reserve_car() to accept reservation_type + deposit_amount
-- 7. Schedule pg_cron job (every hour)
-- ============================================================================

-- 1. Add new columns to car_reservations
ALTER TABLE public.car_reservations
  ADD COLUMN IF NOT EXISTS reservation_type TEXT NOT NULL DEFAULT 'temporary'
    CHECK (reservation_type IN ('temporary', 'deposit')),
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(12,2);

-- 2. Update release_reason CHECK to include 'expired'
ALTER TABLE public.car_reservations DROP CONSTRAINT IF EXISTS car_reservations_release_reason_check;
ALTER TABLE public.car_reservations ADD CONSTRAINT car_reservations_release_reason_check
  CHECK (release_reason IN ('sold', 'cancelled', 'replaced', 'expired'));

-- 3. Partial index for efficient expired reservation lookup
CREATE INDEX IF NOT EXISTS idx_car_reservations_expires
  ON public.car_reservations(expires_at)
  WHERE released_at IS NULL AND reservation_type = 'temporary';

-- 4. Add 'reservation_expired' notification type
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'reservation_expired';

-- 5. Expiration RPC — called by pg_cron every hour
CREATE OR REPLACE FUNCTION public.expire_car_reservations()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INT := 0;
  v_reservation RECORD;
BEGIN
  FOR v_reservation IN
    SELECT cr.id, cr.car_id, cr.reserved_by
    FROM car_reservations cr
    WHERE cr.released_at IS NULL
      AND cr.reservation_type = 'temporary'
      AND cr.expires_at IS NOT NULL
      AND cr.expires_at < now()
    FOR UPDATE OF cr SKIP LOCKED
  LOOP
    -- Release reservation
    UPDATE car_reservations
    SET released_at = now(), release_reason = 'expired'
    WHERE id = v_reservation.id;

    -- Set car back to available (only if still reserved)
    UPDATE cars
    SET status = 'available', sold_to = NULL
    WHERE id = v_reservation.car_id AND status = 'reserved';

    -- Create notification for the agent who reserved
    INSERT INTO notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    SELECT
      v_reservation.reserved_by,
      c.dealership_id,
      'reservation_expired',
      'Rezervare expirată',
      'Rezervarea pentru ' || c.make || ' ' || c.model || ' a expirat automat (48h)',
      '/cars?carId=' || c.id::text,
      'car',
      c.id
    FROM cars c
    WHERE c.id = v_reservation.car_id
      AND v_reservation.reserved_by IS NOT NULL;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- 6. Update reserve_car() to accept reservation_type + deposit_amount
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

  -- Release any existing active reservation on this car
  UPDATE car_reservations
     SET released_at = now(),
         release_reason = 'replaced'
   WHERE car_id = p_car_id
     AND released_at IS NULL;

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

-- 7. Schedule pg_cron job to expire reservations every hour
-- Uses direct SQL call (no Edge Function needed since it's a local RPC)
DO $$
BEGIN
  -- Unschedule if already exists
  PERFORM cron.unschedule('expire-car-reservations');
EXCEPTION WHEN OTHERS THEN
  -- Job didn't exist, ignore
END;
$$;

SELECT cron.schedule(
  'expire-car-reservations',
  '0 * * * *',
  $$SELECT public.expire_car_reservations()$$
);
