-- ============================================================
-- Server-side Pagination: extensions, indexes, search vectors
-- ============================================================

-- 1. Enable pg_trgm for ILIKE performance
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- 2. Generated tsvector columns for full-text search
-- ============================================================

-- Customers: searchable on first_name, last_name, company_name, email, phone
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple',
      coalesce(first_name, '') || ' ' ||
      coalesce(last_name, '') || ' ' ||
      coalesce(company_name, '') || ' ' ||
      coalesce(email, '') || ' ' ||
      coalesce(phone, '')
    )
  ) STORED;

-- Cars: searchable on make, model, vin, registration_number, stock_number
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple',
      coalesce(make, '') || ' ' ||
      coalesce(model, '') || ' ' ||
      coalesce(vin, '') || ' ' ||
      coalesce(registration_number, '') || ' ' ||
      coalesce(stock_number, '')
    )
  ) STORED;

-- ============================================================
-- 3. GIN indexes for full-text search (tsvector)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_customers_search_vector
  ON customers USING GIN (search_vector);

CREATE INDEX IF NOT EXISTS idx_cars_search_vector
  ON cars USING GIN (search_vector);

-- ============================================================
-- 4. GIN trigram indexes for ILIKE partial matching
-- ============================================================

-- Customers
CREATE INDEX IF NOT EXISTS idx_customers_first_name_trgm
  ON customers USING GIN (first_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_last_name_trgm
  ON customers USING GIN (last_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_company_name_trgm
  ON customers USING GIN (company_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_phone_trgm
  ON customers USING GIN (phone gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_customers_email_trgm
  ON customers USING GIN (email gin_trgm_ops);

-- Cars
CREATE INDEX IF NOT EXISTS idx_cars_make_trgm
  ON cars USING GIN (make gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_model_trgm
  ON cars USING GIN (model gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_vin_trgm
  ON cars USING GIN (vin gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_cars_registration_number_trgm
  ON cars USING GIN (registration_number gin_trgm_ops);

-- Tasks
CREATE INDEX IF NOT EXISTS idx_tasks_title_trgm
  ON tasks USING GIN (title gin_trgm_ops);

-- Invoices
CREATE INDEX IF NOT EXISTS idx_invoices_invoice_number_trgm
  ON invoices USING GIN (invoice_number gin_trgm_ops);

-- Service Orders
CREATE INDEX IF NOT EXISTS idx_service_orders_order_number_trgm
  ON service_orders USING GIN (order_number gin_trgm_ops);

-- ============================================================
-- 5. Composite B-tree indexes for filter+sort (keyset pagination)
--    Pattern: (dealership_id, <filter_col>, updated_at DESC, id DESC)
-- ============================================================

-- Customers: filtered by lead_status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_customers_dealership_status_updated
  ON customers (dealership_id, lead_status, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Cars: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_cars_dealership_status_updated
  ON cars (dealership_id, status, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

-- Sales: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_sales_dealership_status_updated
  ON sales (dealership_id, status, updated_at DESC, id DESC);

-- Tasks: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_tasks_dealership_status_updated
  ON tasks (dealership_id, status, updated_at DESC, id DESC);

-- Invoices: sorted by updated_at DESC (no status filter today)
CREATE INDEX IF NOT EXISTS idx_invoices_dealership_updated
  ON invoices (dealership_id, updated_at DESC, id DESC);

-- Service Orders: filtered by status, sorted by updated_at DESC
CREATE INDEX IF NOT EXISTS idx_service_orders_dealership_status_updated
  ON service_orders (dealership_id, status, updated_at DESC, id DESC);

-- Test Drives: already uses RPC, but add index anyway for future use
CREATE INDEX IF NOT EXISTS idx_test_drives_dealership_status_updated
  ON test_drives (dealership_id, status, updated_at DESC, id DESC);

-- ============================================================
-- 6. Basic dealership_id + updated_at index (for unfiltered sorts)
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_customers_dealership_updated
  ON customers (dealership_id, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cars_dealership_updated
  ON cars (dealership_id, updated_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sales_dealership_updated
  ON sales (dealership_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_tasks_dealership_updated
  ON tasks (dealership_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_service_orders_dealership_updated
  ON service_orders (dealership_id, updated_at DESC, id DESC);
