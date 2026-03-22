-- Add car_id column to activity_log for direct car reference
-- and backfill from existing records

-- 1. Add column (IF NOT EXISTS via DO block since ALTER TABLE ADD COLUMN IF NOT EXISTS is PG 9.6+)
ALTER TABLE public.activity_log
  ADD COLUMN IF NOT EXISTS car_id UUID REFERENCES public.cars(id) ON DELETE SET NULL;

-- 2. Add composite index for car activity queries
CREATE INDEX IF NOT EXISTS idx_activity_log_car
  ON public.activity_log (car_id, created_at DESC);

-- 3. Backfill car_id from existing activity records

-- 3a. entity_type = 'cars' → entity_id IS the car_id
UPDATE public.activity_log
SET car_id = entity_id
WHERE entity_type = 'cars'
  AND car_id IS NULL
  AND entity_id IS NOT NULL
  AND EXISTS (SELECT 1 FROM public.cars WHERE id = entity_id);

-- 3b. entity_type = 'contracts' or 'test_drives' → join contracts table to get car_id
--     (test_drives are stored in contracts table with document_type = 'test_drive')
UPDATE public.activity_log al
SET car_id = c.car_id
FROM public.contracts c
WHERE al.entity_type IN ('contracts', 'test_drives')
  AND al.car_id IS NULL
  AND al.entity_id IS NOT NULL
  AND c.id = al.entity_id;

-- 3c. entity_type = 'service_orders' → join service_orders table to get car_id
UPDATE public.activity_log al
SET car_id = so.car_id
FROM public.service_orders so
WHERE al.entity_type = 'service_orders'
  AND al.car_id IS NULL
  AND al.entity_id IS NOT NULL
  AND so.id = al.entity_id;
