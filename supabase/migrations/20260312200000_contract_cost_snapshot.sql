-- Snapshot cost & list_price on contracts at signing time
-- Prevents retroactive changes to historical margins when car costs are updated later

ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS cost_at_signing NUMERIC,
  ADD COLUMN IF NOT EXISTS list_price_at_signing NUMERIC;

COMMENT ON COLUMN contracts.cost_at_signing IS 'Snapshot of car.total_cost at contract creation — immutable for margin accuracy';
COMMENT ON COLUMN contracts.list_price_at_signing IS 'Snapshot of car.list_price at contract creation — immutable for margin accuracy';

-- Trigger: auto-populate snapshot fields from the linked car on INSERT or car_id UPDATE
CREATE OR REPLACE FUNCTION snapshot_car_costs_on_contract()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Populate if car_id is set and either snapshot field is missing
  IF NEW.car_id IS NOT NULL AND (NEW.cost_at_signing IS NULL OR NEW.list_price_at_signing IS NULL) THEN
    SELECT COALESCE(NEW.cost_at_signing, total_cost), COALESCE(NEW.list_price_at_signing, list_price)
      INTO NEW.cost_at_signing, NEW.list_price_at_signing
      FROM cars
     WHERE id = NEW.car_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_snapshot_car_costs ON contracts;
CREATE TRIGGER trg_snapshot_car_costs
  BEFORE INSERT OR UPDATE OF car_id ON contracts
  FOR EACH ROW
  EXECUTE FUNCTION snapshot_car_costs_on_contract();

-- Prevent modification of snapshot fields after initial population
CREATE OR REPLACE FUNCTION prevent_snapshot_overwrite()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.cost_at_signing IS NOT NULL AND NEW.cost_at_signing IS DISTINCT FROM OLD.cost_at_signing THEN
    RAISE EXCEPTION 'cost_at_signing is immutable once set';
  END IF;
  IF OLD.list_price_at_signing IS NOT NULL AND NEW.list_price_at_signing IS DISTINCT FROM OLD.list_price_at_signing THEN
    RAISE EXCEPTION 'list_price_at_signing is immutable once set';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_snapshot_overwrite ON contracts;
CREATE TRIGGER trg_prevent_snapshot_overwrite
  BEFORE UPDATE OF cost_at_signing, list_price_at_signing ON contracts
  FOR EACH ROW
  EXECUTE FUNCTION prevent_snapshot_overwrite();

-- Backfill existing contracts with current car costs (best-effort for historical data)
UPDATE contracts c
   SET cost_at_signing = COALESCE(c.cost_at_signing, cars.total_cost),
       list_price_at_signing = COALESCE(c.list_price_at_signing, cars.list_price)
  FROM cars
 WHERE c.car_id = cars.id
   AND (c.cost_at_signing IS NULL OR c.list_price_at_signing IS NULL);
