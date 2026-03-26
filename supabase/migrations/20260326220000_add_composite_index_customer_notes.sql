-- Composite index for efficient note queries: filter by customer, sort by newest first
CREATE INDEX IF NOT EXISTS idx_customer_notes_customer_created
  ON customer_notes (customer_id, created_at DESC);
