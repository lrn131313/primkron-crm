-- Index new FK columns for query performance
CREATE INDEX IF NOT EXISTS idx_invoices_service_order_id ON invoices(service_order_id);
CREATE INDEX IF NOT EXISTS idx_tasks_linked_entity ON tasks(linked_entity_type, linked_entity_id);
