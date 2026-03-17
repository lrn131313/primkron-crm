-- Reservation Waitlist table
CREATE TABLE public.car_reservation_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  car_id uuid NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  position integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'notified', 'converted', 'expired', 'cancelled')),
  notes text,
  created_at timestamptz DEFAULT now() NOT NULL,
  notified_at timestamptz,
  expires_at timestamptz
);

-- Indexes
CREATE INDEX idx_waitlist_car ON public.car_reservation_waitlist(car_id);
CREATE INDEX idx_waitlist_customer ON public.car_reservation_waitlist(customer_id);
CREATE INDEX idx_waitlist_status ON public.car_reservation_waitlist(status) WHERE status = 'waiting';

-- Unique: one waiting entry per customer per car
CREATE UNIQUE INDEX idx_waitlist_unique_active
  ON public.car_reservation_waitlist(car_id, customer_id)
  WHERE status = 'waiting';

-- RLS
ALTER TABLE public.car_reservation_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view waitlist for their dealership"
  ON public.car_reservation_waitlist FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can insert waitlist for their dealership"
  ON public.car_reservation_waitlist FOR INSERT
  WITH CHECK (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can update waitlist for their dealership"
  ON public.car_reservation_waitlist FOR UPDATE
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can delete waitlist for their dealership"
  ON public.car_reservation_waitlist FOR DELETE
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));
