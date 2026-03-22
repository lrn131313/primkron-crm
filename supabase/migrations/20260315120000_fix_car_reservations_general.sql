-- ============================================================
-- Fix: car_reservations RLS — allow "rezervare generală" (customer_id NULL)
-- 1. Make customer_id nullable (general reservation = no customer)
-- 2. Update all RLS policies to check via car_id → cars.dealership_id
--    instead of customer_id → customers.dealership_id
-- 3. Update DELETE policy from audit fix migration too
-- ============================================================

-- 1. Make customer_id nullable
ALTER TABLE public.car_reservations ALTER COLUMN customer_id DROP NOT NULL;

-- 2. Replace SELECT policy — use car_id for dealership check
DROP POLICY IF EXISTS "Users can view car reservations" ON public.car_reservations;
CREATE POLICY "Users can view car reservations"
  ON public.car_reservations FOR SELECT
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      JOIN public.profiles p ON p.dealership_id = ca.dealership_id
      WHERE p.id = auth.uid()
    )
  );

-- 3. Replace INSERT policy — car must be in user's dealership;
--    customer (if provided) must also be in the same dealership
DROP POLICY IF EXISTS "Users can insert car reservations" ON public.car_reservations;
CREATE POLICY "Users can insert car reservations"
  ON public.car_reservations FOR INSERT
  WITH CHECK (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      JOIN public.profiles p ON p.dealership_id = ca.dealership_id
      WHERE p.id = auth.uid()
    )
    AND (
      customer_id IS NULL
      OR customer_id IN (
        SELECT c.id FROM public.customers c
        JOIN public.profiles p ON p.dealership_id = c.dealership_id
        WHERE p.id = auth.uid()
      )
    )
  );

-- 4. Replace UPDATE policy — use car_id for dealership check
DROP POLICY IF EXISTS "Users can update car reservations" ON public.car_reservations;
CREATE POLICY "Users can update car reservations"
  ON public.car_reservations FOR UPDATE
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      JOIN public.profiles p ON p.dealership_id = ca.dealership_id
      WHERE p.id = auth.uid()
    )
  );

-- 5. Replace DELETE policy — use car_id for dealership check
DROP POLICY IF EXISTS "Users can delete car reservations" ON public.car_reservations;
CREATE POLICY "Users can delete car reservations"
  ON public.car_reservations FOR DELETE
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      JOIN public.profiles p ON p.dealership_id = ca.dealership_id
      WHERE p.id = auth.uid()
    )
  );
