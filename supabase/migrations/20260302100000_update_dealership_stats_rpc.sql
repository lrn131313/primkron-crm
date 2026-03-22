-- Update get_dealership_stats RPC to include test drives and monthly revenue
-- Needed for the new VeloDesk-style dashboard cards
-- Must DROP first because return type changed (PostgreSQL limitation)

DROP FUNCTION IF EXISTS get_dealership_stats(UUID);

CREATE OR REPLACE FUNCTION get_dealership_stats(p_dealership_id UUID)
RETURNS TABLE (
  total_cars BIGINT,
  available_cars BIGINT,
  reserved_cars BIGINT,
  sold_this_month BIGINT,
  total_customers BIGINT,
  active_leads BIGINT,
  pending_tasks BIGINT,
  overdue_tasks BIGINT,
  active_deals BIGINT,
  pipeline_value NUMERIC,
  revenue_this_month NUMERIC,
  test_drives_today BIGINT,
  test_drives_month BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM cars WHERE dealership_id = p_dealership_id AND deleted_at IS NULL),
    (SELECT COUNT(*) FROM cars WHERE dealership_id = p_dealership_id AND status = 'available' AND deleted_at IS NULL),
    (SELECT COUNT(*) FROM cars WHERE dealership_id = p_dealership_id AND status = 'reserved' AND deleted_at IS NULL),
    (SELECT COUNT(*) FROM cars WHERE dealership_id = p_dealership_id AND status = 'sold' AND sold_at >= DATE_TRUNC('month', NOW())),
    (SELECT COUNT(*) FROM customers WHERE dealership_id = p_dealership_id AND deleted_at IS NULL),
    (SELECT COUNT(*) FROM customers WHERE dealership_id = p_dealership_id AND lead_status NOT IN ('closed_won', 'closed_lost') AND deleted_at IS NULL),
    (SELECT COUNT(*) FROM tasks WHERE dealership_id = p_dealership_id AND status = 'pending'),
    (SELECT COUNT(*) FROM tasks WHERE dealership_id = p_dealership_id AND due_date < NOW() AND status NOT IN ('completed', 'cancelled')),
    (SELECT COUNT(*) FROM sales_pipeline WHERE dealership_id = p_dealership_id AND stage NOT IN ('closed_won', 'closed_lost')),
    (SELECT COALESCE(SUM(expected_price), 0) FROM sales_pipeline WHERE dealership_id = p_dealership_id AND stage NOT IN ('closed_won', 'closed_lost')),
    -- New: monthly revenue from signed contracts
    (SELECT COALESCE(SUM(c.sale_price), 0) FROM contracts c WHERE c.dealership_id = p_dealership_id AND c.document_type IN ('cvcs', 'cvc_cadru') AND c.status = 'signed' AND c.signed_date IS NOT NULL AND c.signed_date::DATE >= DATE_TRUNC('month', NOW())),
    -- New: test drives today
    (SELECT COUNT(*) FROM contracts c WHERE c.dealership_id = p_dealership_id AND c.document_type = 'test_drive' AND c.test_drive_date::DATE = CURRENT_DATE),
    -- New: test drives this month
    (SELECT COUNT(*) FROM contracts c WHERE c.dealership_id = p_dealership_id AND c.document_type = 'test_drive' AND c.test_drive_date::DATE >= DATE_TRUNC('month', NOW()) AND c.test_drive_date::DATE <= (DATE_TRUNC('month', NOW()) + INTERVAL '1 month - 1 day'));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
