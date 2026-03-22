-- Car reservations history table
CREATE TABLE IF NOT EXISTS public.car_reservations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  car_id uuid NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  reserved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reserved_at timestamptz DEFAULT now() NOT NULL,
  released_at timestamptz,
  release_reason text CHECK (release_reason IN ('sold', 'cancelled', 'replaced')),
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_car_reservations_customer ON public.car_reservations(customer_id);
CREATE INDEX IF NOT EXISTS idx_car_reservations_car ON public.car_reservations(car_id);

-- Prevent double-booking: only one active reservation per car
CREATE UNIQUE INDEX IF NOT EXISTS idx_car_reservations_unique_active_car
  ON public.car_reservations(car_id)
  WHERE released_at IS NULL;

-- RLS
ALTER TABLE public.car_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view car reservations" ON public.car_reservations;
CREATE POLICY "Users can view car reservations"
  ON public.car_reservations FOR SELECT
  USING (
    customer_id IN (
      SELECT c.id FROM public.customers c
      JOIN public.profiles p ON p.dealership_id = c.dealership_id
      WHERE p.id = auth.uid()
    )
  );

-- INSERT checks BOTH customer_id AND car_id belong to user's dealership (cross-tenant protection)
DROP POLICY IF EXISTS "Users can insert car reservations" ON public.car_reservations;
CREATE POLICY "Users can insert car reservations"
  ON public.car_reservations FOR INSERT
  WITH CHECK (
    customer_id IN (
      SELECT c.id FROM public.customers c
      JOIN public.profiles p ON p.dealership_id = c.dealership_id
      WHERE p.id = auth.uid()
    )
    AND car_id IN (
      SELECT ca.id FROM public.cars ca
      JOIN public.profiles p ON p.dealership_id = ca.dealership_id
      WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can update car reservations" ON public.car_reservations;
CREATE POLICY "Users can update car reservations"
  ON public.car_reservations FOR UPDATE
  USING (
    customer_id IN (
      SELECT c.id FROM public.customers c
      JOIN public.profiles p ON p.dealership_id = c.dealership_id
      WHERE p.id = auth.uid()
    )
  );
