-- ============================================================
-- Part 1: Credit Notes (Storno) for invoices
-- ============================================================

-- Add original_invoice_id for storno references
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS original_invoice_id UUID REFERENCES invoices(id);

-- Add comment
COMMENT ON COLUMN invoices.original_invoice_id IS 'For storno/credit note invoices, references the original invoice being reversed';

-- Note: invoice_type already has 'storno' as a valid value in the existing CHECK constraint.
-- Storno invoices have negative total_with_vat and reference original_invoice_id.

-- ============================================================
-- Part 2: Document Versioning for contracts
-- ============================================================

-- Add version tracking columns to contracts table
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS previous_version_id UUID REFERENCES contracts(id);

-- Add 'superseded' to contract_status enum if not exists
DO $$
BEGIN
  ALTER TYPE contract_status ADD VALUE IF NOT EXISTS 'superseded';
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Also update the TEXT CHECK constraint on contracts.status to allow 'superseded'
-- The contracts table uses a TEXT CHECK, not the enum directly
ALTER TABLE contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IN ('draft', 'signed', 'cancelled', 'superseded'));

COMMENT ON COLUMN contracts.version IS 'Document version number, increments on each revision';
COMMENT ON COLUMN contracts.previous_version_id IS 'FK to previous version of this contract, NULL for version 1';
