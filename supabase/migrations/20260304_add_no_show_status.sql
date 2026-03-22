-- Add 'no_show' to contracts status CHECK constraint
-- Uses NOT VALID + VALIDATE pattern to avoid ACCESS EXCLUSIVE lock on large tables

ALTER TABLE public.contracts
  ADD CONSTRAINT contracts_status_check_new
  CHECK (status IN ('draft', 'generated', 'signed', 'cancelled', 'in_progress', 'no_show')) NOT VALID;

ALTER TABLE public.contracts VALIDATE CONSTRAINT contracts_status_check_new;

ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_status_check;

ALTER TABLE public.contracts RENAME CONSTRAINT contracts_status_check_new TO contracts_status_check;
