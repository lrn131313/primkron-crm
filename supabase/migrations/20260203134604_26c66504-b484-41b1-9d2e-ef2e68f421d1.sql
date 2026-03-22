-- =====================================================
-- FIX SECURITY ISSUES
-- =====================================================

-- 1. Drop and recreate views with security_invoker = true
DROP VIEW IF EXISTS saas_dealers_overview;
DROP VIEW IF EXISTS saas_revenue_summary;
DROP VIEW IF EXISTS saas_pending_approvals;

CREATE VIEW saas_dealers_overview 
WITH (security_invoker = true) AS
SELECT 
  d.id,
  d.company_name,
  d.cui,
  d.email,
  d.city,
  d.created_at as registered_at,
  s.status as subscription_status,
  sp.name as plan_name,
  s.current_period_end,
  s.trial_ends_at,
  CASE 
    WHEN s.status = 'trial' AND s.trial_ends_at < NOW() THEN true
    WHEN s.status = 'active' AND s.current_period_end < NOW() THEN true
    ELSE false
  END as is_expired,
  (SELECT COUNT(*) FROM cars c WHERE c.dealership_id = d.id AND c.deleted_at IS NULL) as total_cars,
  (SELECT COUNT(*) FROM profiles p WHERE p.dealership_id = d.id AND p.is_active = true) as total_users,
  d.pending_settings_change IS NOT NULL as has_pending_approval
FROM dealerships d
LEFT JOIN subscriptions s ON d.id = s.dealership_id AND s.status IN ('trial', 'active')
LEFT JOIN subscription_plans sp ON s.plan_id = sp.id
WHERE d.deleted_at IS NULL;

CREATE VIEW saas_revenue_summary 
WITH (security_invoker = true) AS
SELECT
  DATE_TRUNC('month', i.paid_at) as month,
  COUNT(*) as invoices_paid,
  SUM(i.total) as total_revenue,
  SUM(i.vat_amount) as total_vat,
  i.currency
FROM invoices i
WHERE i.status = 'paid'
GROUP BY DATE_TRUNC('month', i.paid_at), i.currency
ORDER BY month DESC;

CREATE VIEW saas_pending_approvals 
WITH (security_invoker = true) AS
SELECT 
  d.id,
  d.company_name,
  d.pending_settings_change,
  d.settings_change_requested_at,
  EXTRACT(DAY FROM (NOW() - d.settings_change_requested_at)) as days_pending
FROM dealerships d
WHERE d.pending_settings_change IS NOT NULL
ORDER BY d.settings_change_requested_at ASC;

-- 2. Fix overly permissive INSERT policies
DROP POLICY IF EXISTS "System can create notifications" ON notifications;
DROP POLICY IF EXISTS "System creates onboarding" ON onboarding_progress;

-- Notifications: Only allow insert for own notifications or via triggers (saas_admin)
CREATE POLICY "Users and system can create notifications"
ON notifications FOR INSERT
WITH CHECK (
  user_id = auth.uid() 
  OR is_saas_admin(auth.uid())
  OR dealership_id = get_user_dealership_id(auth.uid())
);

-- Onboarding: Only dealership owners or saas_admin can create
CREATE POLICY "Owners and system create onboarding"
ON onboarding_progress FOR INSERT
WITH CHECK (
  dealership_id = get_user_dealership_id(auth.uid())
  OR is_saas_admin(auth.uid())
);