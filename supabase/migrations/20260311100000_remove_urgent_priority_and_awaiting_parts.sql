-- Remove 'urgent' priority and 'awaiting_parts' status from service_orders

-- Migrate existing data
UPDATE public.service_orders SET priority = 'high' WHERE priority = 'urgent';
UPDATE public.service_orders SET status = 'scheduled' WHERE status = 'awaiting_parts';

-- Update priority constraint: only low, normal, high
ALTER TABLE public.service_orders DROP CONSTRAINT IF EXISTS service_orders_priority_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_priority_check' AND conrelid = 'public.service_orders'::regclass) THEN
    ALTER TABLE public.service_orders ADD CONSTRAINT service_orders_priority_check
      CHECK (priority IN ('low', 'normal', 'high'));
  END IF;
END $$;

-- Update status constraint: only scheduled, in_service, completed, cancelled
ALTER TABLE public.service_orders DROP CONSTRAINT IF EXISTS service_orders_status_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_orders_status_check' AND conrelid = 'public.service_orders'::regclass) THEN
    ALTER TABLE public.service_orders ADD CONSTRAINT service_orders_status_check
      CHECK (status IN ('scheduled', 'in_service', 'completed', 'cancelled'));
  END IF;
END $$;
