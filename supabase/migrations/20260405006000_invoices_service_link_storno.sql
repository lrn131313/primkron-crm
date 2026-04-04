-- Link invoices to service orders
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_order_id uuid;

-- Add FK to service_orders
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'invoices_service_order_id_fkey'
      AND table_name = 'invoices'
  ) THEN
    ALTER TABLE invoices
      ADD CONSTRAINT invoices_service_order_id_fkey
      FOREIGN KEY (service_order_id) REFERENCES service_orders(id);
  END IF;
END $$;

-- Storno safety: invoice cannot reference itself
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_storno_self_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_storno_self_check
  CHECK (original_invoice_id IS NULL OR original_invoice_id <> id);
