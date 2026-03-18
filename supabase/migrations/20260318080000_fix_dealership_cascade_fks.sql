-- Fix dealership-level FK constraints: add ON DELETE CASCADE.
-- These 4 tables have FK to dealerships but default to RESTRICT (no ON DELETE specified),
-- which blocks dealership deletion if any child records exist.
-- All other child tables already have ON DELETE CASCADE.

-- 1. invoices → dealerships
ALTER TABLE public.invoices
  DROP CONSTRAINT IF EXISTS invoices_dealership_id_fkey;
ALTER TABLE public.invoices
  ADD CONSTRAINT invoices_dealership_id_fkey
  FOREIGN KEY (dealership_id) REFERENCES public.dealerships(id) ON DELETE CASCADE;

-- 2. branches → dealerships
ALTER TABLE public.branches
  DROP CONSTRAINT IF EXISTS branches_dealership_id_fkey;
ALTER TABLE public.branches
  ADD CONSTRAINT branches_dealership_id_fkey
  FOREIGN KEY (dealership_id) REFERENCES public.dealerships(id) ON DELETE CASCADE;

-- 3. communication_logs → dealerships
ALTER TABLE public.communication_logs
  DROP CONSTRAINT IF EXISTS communication_logs_dealership_id_fkey;
ALTER TABLE public.communication_logs
  ADD CONSTRAINT communication_logs_dealership_id_fkey
  FOREIGN KEY (dealership_id) REFERENCES public.dealerships(id) ON DELETE CASCADE;

-- 4. automation_rules → dealerships
ALTER TABLE public.automation_rules
  DROP CONSTRAINT IF EXISTS automation_rules_dealership_id_fkey;
ALTER TABLE public.automation_rules
  ADD CONSTRAINT automation_rules_dealership_id_fkey
  FOREIGN KEY (dealership_id) REFERENCES public.dealerships(id) ON DELETE CASCADE;
