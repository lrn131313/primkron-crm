-- Add customer_id to activity_log for per-customer activity filtering
ALTER TABLE public.activity_log
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_activity_log_customer
  ON public.activity_log(customer_id, created_at DESC);
