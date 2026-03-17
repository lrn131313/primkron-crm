-- Simplify contract statuses: remove 'in_progress' and 'no_show'
-- Move existing rows to 'draft' before updating the constraint

-- 1. Migrate existing data
UPDATE public.contracts SET status = 'draft' WHERE status IN ('in_progress', 'no_show');

-- 2. Replace CHECK constraint
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_status_check;

ALTER TABLE public.contracts
  ADD CONSTRAINT contracts_status_check
  CHECK (status IN ('draft', 'generated', 'signed', 'cancelled'));
