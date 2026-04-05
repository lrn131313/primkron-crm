-- Service orders soft-delete: add deleted_at column (Romanian accounting law: service orders cannot be hard-deleted)
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_service_orders_deleted_at
  ON service_orders (dealership_id, deleted_at)
  WHERE deleted_at IS NULL;
