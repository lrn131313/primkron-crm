-- ============================================================
-- Part 1: Credit Notes (Storno) for invoices
-- ============================================================

-- Add original_invoice_id for storno references
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS original_invoice_id UUID REFERENCES invoices(id);

COMMENT ON COLUMN invoices.original_invoice_id IS 'For storno/credit note invoices, references the original invoice being reversed';

-- ============================================================
-- Part 2: Document Versioning for contracts
-- ============================================================

-- Add version tracking columns to contracts table
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS previous_version_id UUID REFERENCES contracts(id);

-- Update the CHECK constraint to include 'superseded'
-- First find and drop existing constraint, then recreate with all values
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  -- Find the existing CHECK constraint on contracts.status
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
  WHERE con.conrelid = 'public.contracts'::regclass
    AND att.attname = 'status'
    AND con.contype = 'c'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.contracts DROP CONSTRAINT ' || constraint_name;
  END IF;

  -- Recreate with superseded added
  ALTER TABLE public.contracts ADD CONSTRAINT contracts_status_check
    CHECK (status IN ('draft', 'generated', 'ready', 'signed', 'executed', 'cancelled', 'superseded'));
END $$;

COMMENT ON COLUMN contracts.version IS 'Document version number, increments on each revision';
COMMENT ON COLUMN contracts.previous_version_id IS 'FK to previous version of this contract, NULL for version 1';
