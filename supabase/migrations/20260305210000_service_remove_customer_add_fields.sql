-- Service module: remove customer requirement, add mechanic_text + location
-- Customer is no longer required (service = car tracking, not client tracking)

-- 1. Make customer_id nullable
ALTER TABLE service_orders
  ALTER COLUMN customer_id DROP NOT NULL;

-- 2. Add mechanic free-text field (replaces mechanic_id select)
ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS mechanic_text TEXT;

-- 3. Add location field
ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS location TEXT;

-- 4. Update RLS policies are unaffected (they filter by dealership_id, not customer_id)
