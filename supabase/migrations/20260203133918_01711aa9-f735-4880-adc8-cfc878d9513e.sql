-- =============================================
-- PHASE 3: CUSTOMER RELATIONSHIP MANAGEMENT
-- Customers, Sales Pipeline, Tasks
-- =============================================

-- 3.1 Create Customers Table
CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Basic Info (Required)
  customer_type TEXT CHECK (customer_type IN ('individual', 'business')) NOT NULL,
  first_name TEXT,
  last_name TEXT,
  company_name TEXT,
  
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  
  -- Location
  city TEXT NOT NULL,
  county TEXT,
  country TEXT DEFAULT 'Romania',
  
  -- Address Details (Optional)
  street TEXT,
  street_number TEXT,
  building TEXT,
  staircase TEXT,
  floor TEXT,
  apartment TEXT,
  postal_code TEXT,
  
  -- Fiscal Data (Optional)
  cnp_cui TEXT,
  iban TEXT,
  bank TEXT,
  id_series TEXT,
  id_number TEXT,
  vat_payer BOOLEAN DEFAULT false,
  
  -- CRM Classification
  lead_source TEXT CHECK (lead_source IN ('website', 'walk-in', 'referral', 'social_media', 'other')),
  customer_category TEXT CHECK (customer_category IN ('retail', 'commercial', 'fleet')),
  
  -- Lead Status
  lead_status TEXT CHECK (lead_status IN ('prospect', 'qualified', 'negotiation', 'contacted', 'proposal', 'closed_won', 'closed_lost')) DEFAULT 'prospect',
  
  -- Notes
  notes TEXT,
  
  -- Activity Tracking
  last_contact_date TIMESTAMPTZ,
  last_contacted_by UUID REFERENCES public.profiles(id),
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  added_by UUID REFERENCES public.profiles(id),
  deleted_at TIMESTAMPTZ
);

-- Enable RLS on customers
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Indexes for customers
CREATE INDEX idx_customers_dealership ON public.customers(dealership_id);
CREATE INDEX idx_customers_email ON public.customers(email);
CREATE INDEX idx_customers_phone ON public.customers(phone);
CREATE INDEX idx_customers_lead_status ON public.customers(dealership_id, lead_status);
CREATE INDEX idx_customers_category ON public.customers(dealership_id, customer_category);
CREATE INDEX idx_customers_deleted_at ON public.customers(deleted_at) WHERE deleted_at IS NULL;

-- 3.2 Add sold_to reference to cars (now that customers table exists)
ALTER TABLE public.cars ADD COLUMN sold_to UUID REFERENCES public.customers(id);
CREATE INDEX idx_cars_sold_to ON public.cars(sold_to);

-- 3.3 Create Sales Pipeline Table
CREATE TABLE public.sales_pipeline (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Opportunity Details
  deal_name TEXT NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  car_id UUID REFERENCES public.cars(id) ON DELETE SET NULL,
  
  -- Sales Stage
  stage TEXT CHECK (stage IN ('prospect', 'qualified', 'needs_analysis', 'presentation', 'negotiation', 'closing', 'closed_won', 'closed_lost')) DEFAULT 'prospect',
  
  -- Financial
  expected_price DECIMAL(10, 2),
  probability_percentage INTEGER CHECK (probability_percentage BETWEEN 0 AND 100),
  
  -- Assignment
  assigned_to UUID NOT NULL REFERENCES public.profiles(id),
  
  -- Timing
  expected_close_date DATE,
  closed_date DATE,
  
  -- Notes
  notes TEXT,
  loss_reason TEXT,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on sales_pipeline
ALTER TABLE public.sales_pipeline ENABLE ROW LEVEL SECURITY;

-- Indexes for sales_pipeline
CREATE INDEX idx_sales_pipeline_dealership ON public.sales_pipeline(dealership_id);
CREATE INDEX idx_sales_pipeline_stage ON public.sales_pipeline(dealership_id, stage);
CREATE INDEX idx_sales_pipeline_assigned ON public.sales_pipeline(assigned_to);
CREATE INDEX idx_sales_pipeline_customer ON public.sales_pipeline(customer_id);

-- 3.4 Create Tasks Table
CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Task Details
  title TEXT NOT NULL,
  description TEXT,
  task_type TEXT CHECK (task_type IN ('call', 'email', 'meeting', 'follow_up', 'document_review', 'other')) DEFAULT 'other',
  
  -- Priority & Status
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
  status TEXT CHECK (status IN ('pending', 'in_progress', 'completed', 'overdue', 'cancelled')) DEFAULT 'pending',
  
  -- Assignment
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  assigned_to UUID NOT NULL REFERENCES public.profiles(id),
  
  -- Related Entities (optional)
  related_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  related_car_id UUID REFERENCES public.cars(id) ON DELETE SET NULL,
  
  -- Timing
  due_date TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on tasks
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

-- Indexes for tasks
CREATE INDEX idx_tasks_dealership ON public.tasks(dealership_id);
CREATE INDEX idx_tasks_assigned ON public.tasks(assigned_to, status);
CREATE INDEX idx_tasks_due_date ON public.tasks(dealership_id, due_date) WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX idx_tasks_created_by ON public.tasks(created_by);