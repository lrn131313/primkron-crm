-- ============================================================================
-- Fix orphan "general" reservations that should be linked to a customer.
-- When cars.sold_to is set but the active reservation has customer_id = NULL,
-- update the reservation to match the car's sold_to customer.
-- ============================================================================

-- Step 1: Fix orphan general reservations by linking to car's sold_to customer
UPDATE public.car_reservations cr
SET customer_id = c.sold_to
FROM public.cars c
WHERE cr.car_id = c.id
  AND cr.released_at IS NULL
  AND cr.customer_id IS NULL
  AND c.sold_to IS NOT NULL
  AND c.status = 'reserved';

-- Step 2: Add unique constraint — one active reservation per customer
-- (business rule: a customer can only reserve one car at a time)
CREATE UNIQUE INDEX idx_car_reservations_unique_active_customer
  ON public.car_reservations(customer_id)
  WHERE released_at IS NULL AND customer_id IS NOT NULL;
