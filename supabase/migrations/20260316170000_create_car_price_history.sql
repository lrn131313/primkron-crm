-- Car Price History: track every list_price change on cars

CREATE TABLE IF NOT EXISTS car_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  old_price NUMERIC,
  new_price NUMERIC,
  price_field TEXT NOT NULL DEFAULT 'list_price',
  changed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_car_price_history_car_changed
  ON car_price_history (car_id, changed_at DESC);

CREATE INDEX idx_car_price_history_dealership
  ON car_price_history (dealership_id);

-- RLS
ALTER TABLE car_price_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view price history for own dealership"
  ON car_price_history FOR SELECT
  USING (dealership_id = get_user_dealership_id(auth.uid()));

-- Trigger function (SECURITY DEFINER so it can insert regardless of RLS)
CREATE OR REPLACE FUNCTION fn_log_car_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF OLD.list_price IS DISTINCT FROM NEW.list_price THEN
    INSERT INTO car_price_history (dealership_id, car_id, old_price, new_price, price_field, changed_by)
    VALUES (NEW.dealership_id, NEW.id, OLD.list_price, NEW.list_price, 'list_price', auth.uid());
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger on cars table
CREATE TRIGGER trg_log_car_price_change
  AFTER UPDATE OF list_price ON cars
  FOR EACH ROW
  EXECUTE FUNCTION fn_log_car_price_change();
