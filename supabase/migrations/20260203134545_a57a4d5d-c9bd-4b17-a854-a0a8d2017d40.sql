-- =====================================================
-- AUTOMOTIVE CRM - SUPPLEMENTARY SQL (Adapted)
-- =====================================================

-- =====================================================
-- 1. CREATE ENUMS FOR BILLING
-- =====================================================

-- Subscription plan enum
CREATE TYPE subscription_plan_type AS ENUM ('basic', 'premium', 'enterprise');

-- Invoice status enum
CREATE TYPE invoice_status AS ENUM ('draft', 'pending', 'paid', 'failed', 'refunded', 'void');

-- Notification type enum
CREATE TYPE notification_type AS ENUM (
  'approval_required',
  'approval_granted',
  'approval_rejected',
  'subscription_expiring',
  'subscription_expired',
  'payment_failed',
  'payment_received',
  'new_dealer_signup',
  'task_assigned',
  'task_overdue',
  'system'
);

-- =====================================================
-- 2. SUBSCRIPTION PLANS TABLE
-- =====================================================

CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code subscription_plan_type NOT NULL UNIQUE,
  price_ron DECIMAL(10,2) NOT NULL,
  price_eur DECIMAL(10,2),
  billing_interval TEXT CHECK (billing_interval IN ('monthly', 'yearly')) DEFAULT 'monthly',
  max_cars INTEGER,
  max_agents INTEGER,
  max_storage_mb INTEGER,
  features JSONB DEFAULT '[]',
  is_active BOOLEAN DEFAULT true,
  is_visible BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default plans
INSERT INTO subscription_plans (name, code, price_ron, price_eur, max_cars, max_agents, max_storage_mb, features) VALUES
  ('Basic', 'basic', 149.00, 30.00, 50, 2, 2048, '["inventory", "customers", "tasks"]'),
  ('Premium', 'premium', 299.00, 60.00, 200, 5, 10240, '["inventory", "customers", "tasks", "contracts", "pipeline", "reports"]'),
  ('Enterprise', 'enterprise', 599.00, 120.00, NULL, NULL, NULL, '["inventory", "customers", "tasks", "contracts", "pipeline", "reports", "api_access", "priority_support", "custom_branding"]');

-- =====================================================
-- 3. SUBSCRIPTIONS TABLE
-- =====================================================

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'active', 'suspended', 'cancelled', 'expired')),
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL,
  trial_ends_at TIMESTAMPTZ,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_dealership ON subscriptions(dealership_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_period_end ON subscriptions(current_period_end);

-- Constraint: one active subscription per dealer
CREATE UNIQUE INDEX idx_subscriptions_active_per_dealer 
ON subscriptions(dealership_id) 
WHERE status IN ('trial', 'active');

-- =====================================================
-- 4. INVOICES TABLE
-- =====================================================

CREATE TABLE invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES subscriptions(id),
  invoice_number TEXT NOT NULL UNIQUE,
  subtotal DECIMAL(10,2) NOT NULL,
  vat_percent DECIMAL(5,2) DEFAULT 19.00,
  vat_amount DECIMAL(10,2) NOT NULL,
  total DECIMAL(10,2) NOT NULL,
  currency TEXT DEFAULT 'RON',
  status invoice_status DEFAULT 'pending',
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE NOT NULL,
  paid_at TIMESTAMPTZ,
  period_start DATE,
  period_end DATE,
  stripe_invoice_id TEXT,
  stripe_payment_intent_id TEXT,
  pdf_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_invoices_dealership ON invoices(dealership_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_invoices_due_date ON invoices(due_date) WHERE status = 'pending';

-- Invoice number sequence
CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1000;

-- =====================================================
-- 5. NOTIFICATIONS TABLE
-- =====================================================

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  dealership_id UUID REFERENCES dealerships(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  action_label TEXT,
  related_entity_type TEXT,
  related_entity_id UUID,
  is_read BOOLEAN DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_dealership ON notifications(dealership_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications(user_id, created_at DESC) WHERE is_read = false;

-- =====================================================
-- 6. ONBOARDING PROGRESS TABLE
-- =====================================================

CREATE TABLE onboarding_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL UNIQUE REFERENCES dealerships(id) ON DELETE CASCADE,
  step_company_info BOOLEAN DEFAULT false,
  step_fiscal_data BOOLEAN DEFAULT false,
  step_branding BOOLEAN DEFAULT false,
  step_first_car BOOLEAN DEFAULT false,
  step_first_customer BOOLEAN DEFAULT false,
  step_invite_agent BOOLEAN DEFAULT false,
  step_payment_method BOOLEAN DEFAULT false,
  completed_steps INTEGER DEFAULT 0,
  total_steps INTEGER DEFAULT 7,
  is_complete BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- 7. ENABLE RLS ON ALL NEW TABLES
-- =====================================================

ALTER TABLE subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding_progress ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- 8. RLS POLICIES FOR NEW TABLES
-- =====================================================

-- SUBSCRIPTION PLANS
CREATE POLICY "Anyone can view active plans"
ON subscription_plans FOR SELECT
USING (is_active = true AND is_visible = true);

CREATE POLICY "SaaS admins manage plans"
ON subscription_plans FOR ALL
USING (is_saas_admin(auth.uid()));

-- SUBSCRIPTIONS
CREATE POLICY "Dealers see own subscription"
ON subscriptions FOR SELECT
USING (dealership_id = get_user_dealership_id(auth.uid()) OR is_saas_admin(auth.uid()));

CREATE POLICY "SaaS admins manage subscriptions"
ON subscriptions FOR ALL
USING (is_saas_admin(auth.uid()));

-- INVOICES
CREATE POLICY "Dealers see own invoices"
ON invoices FOR SELECT
USING (dealership_id = get_user_dealership_id(auth.uid()) OR is_saas_admin(auth.uid()));

CREATE POLICY "SaaS admins manage invoices"
ON invoices FOR ALL
USING (is_saas_admin(auth.uid()));

-- NOTIFICATIONS
CREATE POLICY "Users see own notifications"
ON notifications FOR SELECT
USING (user_id = auth.uid() OR is_saas_admin(auth.uid()));

CREATE POLICY "Users update own notifications"
ON notifications FOR UPDATE
USING (user_id = auth.uid());

CREATE POLICY "System can create notifications"
ON notifications FOR INSERT
WITH CHECK (true);

-- ONBOARDING PROGRESS
CREATE POLICY "Dealers see own onboarding"
ON onboarding_progress FOR SELECT
USING (dealership_id = get_user_dealership_id(auth.uid()) OR is_saas_admin(auth.uid()));

CREATE POLICY "Dealers update own onboarding"
ON onboarding_progress FOR UPDATE
USING (dealership_id = get_user_dealership_id(auth.uid()));

CREATE POLICY "System creates onboarding"
ON onboarding_progress FOR INSERT
WITH CHECK (true);

-- =====================================================
-- 9. HELPER FUNCTIONS
-- =====================================================

-- Generate invoice number
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.invoice_number IS NULL THEN
    NEW.invoice_number := 'INV-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('invoice_number_seq')::TEXT, 6, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_generate_invoice_number
BEFORE INSERT ON invoices
FOR EACH ROW
EXECUTE FUNCTION generate_invoice_number();

-- Auto-create onboarding when dealer is created
CREATE OR REPLACE FUNCTION create_onboarding_progress()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO onboarding_progress (dealership_id)
  VALUES (NEW.id)
  ON CONFLICT (dealership_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_create_onboarding
AFTER INSERT ON dealerships
FOR EACH ROW
EXECUTE FUNCTION create_onboarding_progress();

-- Auto-update onboarding progress counters
CREATE OR REPLACE FUNCTION update_onboarding_progress()
RETURNS TRIGGER AS $$
DECLARE
  completed INTEGER := 0;
BEGIN
  IF NEW.step_company_info THEN completed := completed + 1; END IF;
  IF NEW.step_fiscal_data THEN completed := completed + 1; END IF;
  IF NEW.step_branding THEN completed := completed + 1; END IF;
  IF NEW.step_first_car THEN completed := completed + 1; END IF;
  IF NEW.step_first_customer THEN completed := completed + 1; END IF;
  IF NEW.step_invite_agent THEN completed := completed + 1; END IF;
  IF NEW.step_payment_method THEN completed := completed + 1; END IF;
  
  NEW.completed_steps := completed;
  NEW.is_complete := (completed = NEW.total_steps);
  
  IF NEW.is_complete AND (OLD.is_complete = false OR OLD.is_complete IS NULL) THEN
    NEW.completed_at := NOW();
  END IF;
  
  NEW.updated_at := NOW();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_update_onboarding_progress
BEFORE UPDATE ON onboarding_progress
FOR EACH ROW
EXECUTE FUNCTION update_onboarding_progress();

-- Notify SaaS admins on settings change request
CREATE OR REPLACE FUNCTION notify_settings_change_request()
RETURNS TRIGGER AS $$
DECLARE
  admin_record RECORD;
  dealer_name TEXT;
BEGIN
  IF NEW.pending_settings_change IS NOT NULL AND OLD.pending_settings_change IS NULL THEN
    SELECT company_name INTO dealer_name FROM dealerships WHERE id = NEW.id;
    
    FOR admin_record IN 
      SELECT ur.user_id 
      FROM user_roles ur 
      WHERE ur.role = 'saas_admin'
    LOOP
      INSERT INTO notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        admin_record.user_id,
        NEW.id,
        'approval_required',
        'Aprobare necesară: ' || dealer_name,
        'Dealerul "' || dealer_name || '" a solicitat modificarea setărilor.',
        '/admin/approvals/' || NEW.id,
        'dealership',
        NEW.id
      );
    END LOOP;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_notify_settings_change
AFTER UPDATE OF pending_settings_change ON dealerships
FOR EACH ROW
EXECUTE FUNCTION notify_settings_change_request();

-- Notify SaaS admins on new dealer signup
CREATE OR REPLACE FUNCTION notify_new_dealer_signup()
RETURNS TRIGGER AS $$
DECLARE
  admin_record RECORD;
BEGIN
  FOR admin_record IN 
    SELECT ur.user_id 
    FROM user_roles ur 
    WHERE ur.role = 'saas_admin'
  LOOP
    INSERT INTO notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      admin_record.user_id,
      NEW.id,
      'new_dealer_signup',
      'Dealer nou: ' || NEW.company_name,
      'Un dealer nou s-a înregistrat: ' || NEW.company_name || ' (CUI: ' || COALESCE(NEW.cui, 'N/A') || ')',
      '/admin/dealers/' || NEW.id,
      'dealership',
      NEW.id
    );
  END LOOP;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_notify_new_dealer
AFTER INSERT ON dealerships
FOR EACH ROW
EXECUTE FUNCTION notify_new_dealer_signup();

-- =====================================================
-- 10. SUBSCRIPTION LIMITS ENFORCEMENT
-- =====================================================

-- Check car limit before insert
CREATE OR REPLACE FUNCTION check_car_limit()
RETURNS TRIGGER AS $$
DECLARE
  max_limit INTEGER;
  current_count INTEGER;
BEGIN
  SELECT sp.max_cars INTO max_limit
  FROM subscriptions s
  JOIN subscription_plans sp ON s.plan_id = sp.id
  WHERE s.dealership_id = NEW.dealership_id
    AND s.status IN ('trial', 'active')
  ORDER BY s.created_at DESC
  LIMIT 1;
  
  IF max_limit IS NULL THEN
    RETURN NEW;
  END IF;
  
  SELECT COUNT(*) INTO current_count
  FROM cars
  WHERE dealership_id = NEW.dealership_id
    AND deleted_at IS NULL
    AND status != 'sold';
  
  IF current_count >= max_limit THEN
    RAISE EXCEPTION 'Limita de % mașini pentru planul tău a fost atinsă.', max_limit;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_check_car_limit
BEFORE INSERT ON cars
FOR EACH ROW
EXECUTE FUNCTION check_car_limit();

-- Check agent limit before adding profile with agent role
CREATE OR REPLACE FUNCTION check_agent_limit()
RETURNS TRIGGER AS $$
DECLARE
  max_limit INTEGER;
  current_count INTEGER;
  user_role app_role;
BEGIN
  -- Get the role being assigned
  SELECT role INTO user_role 
  FROM user_roles 
  WHERE user_id = NEW.id;
  
  IF user_role != 'agent' THEN
    RETURN NEW;
  END IF;
  
  SELECT sp.max_agents INTO max_limit
  FROM subscriptions s
  JOIN subscription_plans sp ON s.plan_id = sp.id
  WHERE s.dealership_id = NEW.dealership_id
    AND s.status IN ('trial', 'active')
  ORDER BY s.created_at DESC
  LIMIT 1;
  
  IF max_limit IS NULL THEN
    RETURN NEW;
  END IF;
  
  SELECT COUNT(*) INTO current_count
  FROM profiles p
  JOIN user_roles ur ON p.id = ur.user_id
  WHERE p.dealership_id = NEW.dealership_id
    AND ur.role = 'agent'
    AND p.is_active = true;
  
  IF current_count >= max_limit THEN
    RAISE EXCEPTION 'Limita de % agenți pentru planul tău a fost atinsă.', max_limit;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trigger_check_agent_limit
BEFORE INSERT ON profiles
FOR EACH ROW
EXECUTE FUNCTION check_agent_limit();

-- =====================================================
-- 11. SAAS DASHBOARD VIEWS
-- =====================================================

CREATE OR REPLACE VIEW saas_dealers_overview AS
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

CREATE OR REPLACE VIEW saas_revenue_summary AS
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

CREATE OR REPLACE VIEW saas_pending_approvals AS
SELECT 
  d.id,
  d.company_name,
  d.pending_settings_change,
  d.settings_change_requested_at,
  EXTRACT(DAY FROM (NOW() - d.settings_change_requested_at)) as days_pending
FROM dealerships d
WHERE d.pending_settings_change IS NOT NULL
ORDER BY d.settings_change_requested_at ASC;

-- Apply updated_at triggers to new tables
CREATE TRIGGER update_subscription_plans_updated_at 
BEFORE UPDATE ON subscription_plans
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at 
BEFORE UPDATE ON subscriptions
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();