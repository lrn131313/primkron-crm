-- Add notes column to car_reservations for internal reservation notes
ALTER TABLE public.car_reservations
  ADD COLUMN IF NOT EXISTS notes TEXT;
