-- Add FK from car_reservations.reserved_by → profiles.id for PostgREST joins
-- (reserved_by currently references auth.users, but we need profiles for full_name)
ALTER TABLE public.car_reservations
  ADD CONSTRAINT car_reservations_reserved_by_profiles_fkey
  FOREIGN KEY (reserved_by) REFERENCES public.profiles(id)
  ON DELETE SET NULL
  NOT VALID;
