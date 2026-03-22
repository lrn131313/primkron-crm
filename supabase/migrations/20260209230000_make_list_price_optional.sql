-- Make list_price optional (nullable, no minimum requirement)
ALTER TABLE public.cars ALTER COLUMN list_price DROP NOT NULL;
ALTER TABLE public.cars ALTER COLUMN list_price SET DEFAULT 0;

-- Update trigger to allow list_price = 0 or NULL
CREATE OR REPLACE FUNCTION validate_car_price()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.list_price IS NOT NULL AND NEW.list_price < 0 THEN
    RAISE EXCEPTION 'Prețul de listă nu poate fi negativ';
  END IF;
  IF NEW.year < 1900 OR NEW.year > EXTRACT(YEAR FROM NOW()) + 2 THEN
    RAISE EXCEPTION 'Anul vehiculului trebuie să fie între 1900 și anul viitor';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
