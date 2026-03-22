-- Fix security definer views by recreating them with SECURITY INVOKER
-- This ensures RLS policies are applied based on the querying user

-- Drop and recreate views with security_invoker = true
DROP VIEW IF EXISTS active_inventory_with_profit;
DROP VIEW IF EXISTS customer_pipeline_summary;
DROP VIEW IF EXISTS user_task_workload;

-- View: Active inventory with calculated profit margins (SECURITY INVOKER)
CREATE VIEW active_inventory_with_profit 
WITH (security_invoker = true) AS
SELECT 
  c.id,
  c.dealership_id,
  c.vin,
  c.stock_number,
  c.make,
  c.model,
  c.year,
  c.status,
  c.list_price,
  c.total_cost,
  (c.list_price - COALESCE(c.total_cost, 0)) AS potential_profit,
  CASE 
    WHEN COALESCE(c.total_cost, 0) > 0 THEN ROUND(((c.list_price - c.total_cost) / c.total_cost * 100), 2)
    ELSE 0
  END AS profit_margin_percentage,
  c.created_at,
  EXTRACT(DAY FROM (NOW() - c.created_at))::INTEGER AS days_in_inventory
FROM cars c
WHERE c.status != 'sold' AND c.deleted_at IS NULL;

-- View: Customer pipeline summary per dealership (SECURITY INVOKER)
CREATE VIEW customer_pipeline_summary
WITH (security_invoker = true) AS
SELECT 
  dealership_id,
  lead_status,
  COUNT(*) AS customer_count,
  COUNT(*) FILTER (WHERE last_contact_date > NOW() - INTERVAL '7 days') AS contacted_last_week
FROM customers
WHERE deleted_at IS NULL
GROUP BY dealership_id, lead_status;

-- View: Task workload per user (SECURITY INVOKER)
CREATE VIEW user_task_workload
WITH (security_invoker = true) AS
SELECT 
  t.assigned_to AS user_id,
  p.full_name,
  p.dealership_id,
  COUNT(*) FILTER (WHERE t.status = 'pending') AS pending_tasks,
  COUNT(*) FILTER (WHERE t.due_date < NOW() AND t.status NOT IN ('completed', 'cancelled')) AS overdue_tasks,
  COUNT(*) FILTER (WHERE t.status = 'in_progress') AS in_progress_tasks,
  COUNT(*) FILTER (WHERE t.priority = 'high') AS high_priority_tasks
FROM tasks t
JOIN profiles p ON t.assigned_to = p.id
WHERE t.status NOT IN ('completed', 'cancelled')
GROUP BY t.assigned_to, p.full_name, p.dealership_id;