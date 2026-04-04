-- Add title column to service_orders (e.g., "Revizie 30.000 km")
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS title text;
