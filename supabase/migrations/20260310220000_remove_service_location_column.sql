-- Remove location column from service_orders (info moved to mechanic_text)
ALTER TABLE public.service_orders DROP COLUMN IF EXISTS location;
