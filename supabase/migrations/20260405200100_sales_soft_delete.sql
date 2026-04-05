-- Sales soft-delete: add deleted_at column (Romanian accounting law: sales cannot be hard-deleted)
ALTER TABLE sales ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_sales_deleted_at
  ON sales (dealership_id, deleted_at)
  WHERE deleted_at IS NULL;
