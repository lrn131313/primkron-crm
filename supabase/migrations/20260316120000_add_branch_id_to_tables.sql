-- Add branch_id column to core tables for multi-branch filtering
-- All columns are nullable (opt-in filtering)

-- 1. sales
ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_sales_branch_id ON public.sales(branch_id);

-- 2. cars
ALTER TABLE public.cars
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_cars_branch_id ON public.cars(branch_id);

-- 3. customers
ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_customers_branch_id ON public.customers(branch_id);

-- 4. tasks
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_tasks_branch_id ON public.tasks(branch_id);

-- 5. sales_pipeline
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_sales_pipeline_branch_id ON public.sales_pipeline(branch_id);

-- 6. test_drives
ALTER TABLE public.test_drives
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_test_drives_branch_id ON public.test_drives(branch_id);

-- 7. service_orders
ALTER TABLE public.service_orders
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_service_orders_branch_id ON public.service_orders(branch_id);

-- 8. communication_logs
ALTER TABLE public.communication_logs
  ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id);
CREATE INDEX IF NOT EXISTS idx_communication_logs_branch_id ON public.communication_logs(branch_id);
