-- Invoices soft-delete: add deleted_at column (Romanian accounting law: invoices cannot be hard-deleted)
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_invoices_deleted_at
  ON invoices (dealership_id, deleted_at)
  WHERE deleted_at IS NULL;
