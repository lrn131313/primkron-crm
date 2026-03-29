-- Drop generic activity log triggers that create duplicate entries
-- Frontend logActivity() is the single source of truth — it provides:
--   - Semantic action types (car_status_changed vs generic cars_updated)
--   - customer_id and car_id populated correctly
--   - Rich descriptions and metadata
--
-- The triggers only created generic entries like "Updated cars" without customer_id,
-- causing duplicates alongside the frontend's semantic entries.

DROP TRIGGER IF EXISTS log_cars_activity ON cars;
DROP TRIGGER IF EXISTS log_customers_activity ON customers;
DROP TRIGGER IF EXISTS log_contracts_activity ON contracts;

-- Keep the log_activity() function for potential future server-side use,
-- but it's no longer auto-triggered.
