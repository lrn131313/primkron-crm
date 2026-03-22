-- =====================================================
-- AUTOMOTIVE CRM - OPTIMIZED SQL (Adapted for existing schema)
-- =====================================================

-- =====================================================
-- STEP 1: Create ENUMs (excluding already existing ones)
-- =====================================================

-- Vehicle related
DO $$ BEGIN CREATE TYPE vehicle_body_type AS ENUM ('Sedan', 'SUV', 'Truck', 'Van', 'Coupe', 'Hatchback', 'Convertible', 'Wagon', 'Other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE vehicle_status AS ENUM ('available', 'reserved', 'sold', 'in_transit'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE vehicle_condition AS ENUM ('new', 'used'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Customer related
DO $$ BEGIN CREATE TYPE customer_type AS ENUM ('individual', 'business'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE lead_source AS ENUM ('website', 'walk-in', 'referral', 'social_media', 'phone', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE customer_category AS ENUM ('retail', 'commercial', 'fleet'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE lead_status AS ENUM ('prospect', 'qualified', 'negotiation', 'contacted', 'proposal', 'closed_won', 'closed_lost'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Task related
DO $$ BEGIN CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_status AS ENUM ('pending', 'in_progress', 'completed', 'overdue', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE task_type AS ENUM ('call', 'email', 'meeting', 'follow-up', 'document_review', 'other'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Contract related
DO $$ BEGIN CREATE TYPE contract_status AS ENUM ('draft', 'signed', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_method AS ENUM ('cash', 'bank_transfer', 'financing', 'leasing'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Pipeline related
DO $$ BEGIN CREATE TYPE pipeline_stage AS ENUM ('prospect', 'qualified', 'needs_analysis', 'presentation', 'negotiation', 'closing', 'closed_won', 'closed_lost'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Approval related
DO $$ BEGIN CREATE TYPE approval_status AS ENUM ('pending', 'approved', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =====================================================
-- STEP 2: Add approval status column to dealerships
-- =====================================================
ALTER TABLE dealerships ADD COLUMN IF NOT EXISTS settings_approval_status approval_status DEFAULT 'approved';

-- =====================================================
-- STEP 3: Automation Triggers
-- =====================================================

-- Trigger: Auto-calculate price_ron from price_eur * exchange_rate
CREATE OR REPLACE FUNCTION calculate_price_ron()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.price_eur IS NOT NULL AND NEW.exchange_rate IS NOT NULL THEN
    NEW.price_ron = ROUND(NEW.price_eur * NEW.exchange_rate, 2);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_calculate_price_ron ON cars;
CREATE TRIGGER trigger_calculate_price_ron
BEFORE INSERT OR UPDATE OF price_eur, exchange_rate ON cars
FOR EACH ROW
EXECUTE FUNCTION calculate_price_ron();

-- Trigger: Update last_contact_date when customer is updated
CREATE OR REPLACE FUNCTION update_customer_last_contact()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.lead_status IS DISTINCT FROM OLD.lead_status OR NEW.notes IS DISTINCT FROM OLD.notes THEN
    NEW.last_contact_date = NOW();
    NEW.last_contacted_by = auth.uid();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_update_customer_last_contact ON customers;
CREATE TRIGGER trigger_update_customer_last_contact
BEFORE UPDATE ON customers
FOR EACH ROW
EXECUTE FUNCTION update_customer_last_contact();

-- Trigger: Set sold_at timestamp when car status changes to 'sold'
CREATE OR REPLACE FUNCTION set_car_sold_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'sold' AND OLD.status != 'sold' THEN
    NEW.sold_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_set_car_sold_timestamp ON cars;
CREATE TRIGGER trigger_set_car_sold_timestamp
BEFORE UPDATE OF status ON cars
FOR EACH ROW
EXECUTE FUNCTION set_car_sold_timestamp();

-- =====================================================
-- STEP 4: Validation Functions
-- =====================================================

-- Validate CNP/CUI based on customer_type
CREATE OR REPLACE FUNCTION validate_cnp_cui()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.customer_type = 'individual' THEN
    IF NEW.cnp_cui IS NOT NULL AND LENGTH(NEW.cnp_cui) != 13 THEN
      RAISE EXCEPTION 'CNP trebuie să aibă 13 cifre pentru persoană fizică';
    END IF;
  ELSIF NEW.customer_type = 'business' THEN
    IF NEW.cnp_cui IS NOT NULL AND (LENGTH(NEW.cnp_cui) < 2 OR LENGTH(NEW.cnp_cui) > 10) THEN
      RAISE EXCEPTION 'CUI invalid pentru persoană juridică';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_validate_cnp_cui ON customers;
CREATE TRIGGER trigger_validate_cnp_cui
BEFORE INSERT OR UPDATE ON customers
FOR EACH ROW
EXECUTE FUNCTION validate_cnp_cui();

-- Validate VIN (should be 17 characters)
CREATE OR REPLACE FUNCTION validate_vin()
RETURNS TRIGGER AS $$
BEGIN
  IF LENGTH(NEW.vin) != 17 THEN
    RAISE EXCEPTION 'VIN trebuie să aibă exact 17 caractere';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_validate_vin ON cars;
CREATE TRIGGER trigger_validate_vin
BEFORE INSERT OR UPDATE ON cars
FOR EACH ROW
EXECUTE FUNCTION validate_vin();

-- =====================================================
-- STEP 5: Performance Indexes
-- =====================================================

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_cars_status_dealership ON cars(dealership_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_customers_status_dealership ON customers(dealership_id, lead_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_status_assigned ON tasks(assigned_to, status) WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date) WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX IF NOT EXISTS idx_pipeline_stage ON sales_pipeline(dealership_id, stage);

-- Full text search indexes
CREATE INDEX IF NOT EXISTS idx_customers_search ON customers USING gin(
  to_tsvector('simple', COALESCE(first_name, '') || ' ' || COALESCE(last_name, '') || ' ' || COALESCE(company_name, '') || ' ' || COALESCE(email, ''))
);
CREATE INDEX IF NOT EXISTS idx_cars_search ON cars USING gin(
  to_tsvector('simple', COALESCE(make, '') || ' ' || COALESCE(model, '') || ' ' || COALESCE(vin, '') || ' ' || COALESCE(stock_number, ''))
);

-- =====================================================
-- STEP 6: Useful Views for Reporting
-- =====================================================

-- View: Active inventory with calculated profit margins
CREATE OR REPLACE VIEW active_inventory_with_profit AS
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

-- View: Customer pipeline summary per dealership
CREATE OR REPLACE VIEW customer_pipeline_summary AS
SELECT 
  dealership_id,
  lead_status,
  COUNT(*) AS customer_count,
  COUNT(*) FILTER (WHERE last_contact_date > NOW() - INTERVAL '7 days') AS contacted_last_week
FROM customers
WHERE deleted_at IS NULL
GROUP BY dealership_id, lead_status;

-- View: Task workload per user
CREATE OR REPLACE VIEW user_task_workload AS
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

-- =====================================================
-- STEP 7: Helper Functions
-- =====================================================

-- Function: Get overdue tasks for a dealership
CREATE OR REPLACE FUNCTION get_overdue_tasks(p_dealership_id UUID)
RETURNS TABLE (
  task_id UUID,
  title TEXT,
  description TEXT,
  assigned_to_name TEXT,
  days_overdue INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    t.id,
    t.title,
    t.description,
    p.full_name,
    EXTRACT(DAY FROM (NOW() - t.due_date))::INTEGER
  FROM tasks t
  JOIN profiles p ON t.assigned_to = p.id
  WHERE t.dealership_id = p_dealership_id
    AND t.due_date < NOW()
    AND t.status NOT IN ('completed', 'cancelled')
  ORDER BY t.due_date ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function: Get cars that have been in inventory too long
CREATE OR REPLACE FUNCTION get_stale_inventory(p_dealership_id UUID, p_days INTEGER DEFAULT 90)
RETURNS TABLE (
  car_id UUID,
  stock_number TEXT,
  make TEXT,
  model TEXT,
  days_in_stock INTEGER,
  list_price NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id,
    c.stock_number,
    c.make,
    c.model,
    EXTRACT(DAY FROM (NOW() - c.created_at))::INTEGER,
    c.list_price
  FROM cars c
  WHERE c.dealership_id = p_dealership_id
    AND c.status = 'available'
    AND c.deleted_at IS NULL
    AND c.created_at < NOW() - (p_days || ' days')::INTERVAL
  ORDER BY c.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Function: Get dealership dashboard stats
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
  pipeline_value NUMERIC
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
    (SELECT COALESCE(SUM(expected_price), 0) FROM sales_pipeline WHERE dealership_id = p_dealership_id AND stage NOT IN ('closed_won', 'closed_lost'));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- =====================================================
-- STEP 8: Data Integrity Constraints (using triggers instead of CHECK for flexibility)
-- =====================================================

-- Validation trigger for business customers
CREATE OR REPLACE FUNCTION validate_business_customer()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.customer_type = 'business' AND (NEW.company_name IS NULL OR LENGTH(TRIM(NEW.company_name)) = 0) THEN
    RAISE EXCEPTION 'Numele companiei este obligatoriu pentru persoane juridice';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_validate_business_customer ON customers;
CREATE TRIGGER trigger_validate_business_customer
BEFORE INSERT OR UPDATE ON customers
FOR EACH ROW
EXECUTE FUNCTION validate_business_customer();

-- Validation trigger for car prices
CREATE OR REPLACE FUNCTION validate_car_price()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.list_price <= 0 THEN
    RAISE EXCEPTION 'Prețul de listă trebuie să fie mai mare decât 0';
  END IF;
  IF NEW.year < 1900 OR NEW.year > EXTRACT(YEAR FROM NOW()) + 2 THEN
    RAISE EXCEPTION 'Anul vehiculului trebuie să fie între 1900 și anul viitor';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_validate_car_price ON cars;
CREATE TRIGGER trigger_validate_car_price
BEFORE INSERT OR UPDATE ON cars
FOR EACH ROW
EXECUTE FUNCTION validate_car_price();

-- Validation trigger for pipeline probability
CREATE OR REPLACE FUNCTION validate_pipeline_probability()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.probability_percentage IS NOT NULL AND (NEW.probability_percentage < 0 OR NEW.probability_percentage > 100) THEN
    RAISE EXCEPTION 'Probabilitatea trebuie să fie între 0 și 100';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_validate_pipeline_probability ON sales_pipeline;
CREATE TRIGGER trigger_validate_pipeline_probability
BEFORE INSERT OR UPDATE ON sales_pipeline
FOR EACH ROW
EXECUTE FUNCTION validate_pipeline_probability();