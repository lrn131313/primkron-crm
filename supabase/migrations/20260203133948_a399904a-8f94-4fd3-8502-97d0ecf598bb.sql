-- =============================================
-- PHASE 4: CONTRACTS & DOCUMENTS
-- Contracts and Dealership Settings Tables
-- =============================================

-- 4.1 Create Contracts Table
CREATE TABLE public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Contract Parties
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  
  -- Contract Details
  contract_number TEXT NOT NULL,
  
  -- Financial Terms
  sale_price DECIMAL(10, 2) NOT NULL,
  down_payment DECIMAL(10, 2),
  payment_method TEXT CHECK (payment_method IN ('cash', 'bank_transfer', 'financing', 'leasing')),
  
  -- Contract Data
  contract_data JSONB,
  
  -- Status
  status TEXT CHECK (status IN ('draft', 'signed', 'cancelled')) DEFAULT 'draft',
  signed_date DATE,
  
  -- Generated Document
  pdf_url TEXT,
  
  -- Created By
  created_by UUID REFERENCES public.profiles(id),
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on contracts
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;

-- Indexes for contracts
CREATE INDEX idx_contracts_dealership ON public.contracts(dealership_id);
CREATE INDEX idx_contracts_customer ON public.contracts(customer_id);
CREATE INDEX idx_contracts_car ON public.contracts(car_id);
CREATE INDEX idx_contracts_status ON public.contracts(dealership_id, status);
CREATE UNIQUE INDEX idx_contracts_number ON public.contracts(dealership_id, contract_number);

-- 4.2 Create Dealership Settings Table
CREATE TABLE public.dealership_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID UNIQUE NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Branding
  logo_url TEXT,
  
  -- Contract Template Data
  contract_template JSONB,
  
  -- Signature
  signature_url TEXT,
  
  -- Custom Clauses
  custom_clauses TEXT[],
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on dealership_settings
ALTER TABLE public.dealership_settings ENABLE ROW LEVEL SECURITY;

-- Index for dealership_settings
CREATE INDEX idx_dealership_settings_dealership ON public.dealership_settings(dealership_id);

-- =============================================
-- PHASE 5: AUDIT & TRACKING
-- Activity Log Table
-- =============================================

-- 5.1 Create Activity Log Table
CREATE TABLE public.activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Actor
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_name TEXT,
  
  -- Action
  action_type TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  
  -- Details
  description TEXT,
  metadata JSONB,
  
  -- Timestamp
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on activity_log
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

-- Indexes for activity_log
CREATE INDEX idx_activity_log_dealership ON public.activity_log(dealership_id, created_at DESC);
CREATE INDEX idx_activity_log_user ON public.activity_log(user_id, created_at DESC);
CREATE INDEX idx_activity_log_entity ON public.activity_log(entity_type, entity_id);
CREATE INDEX idx_activity_log_action ON public.activity_log(action_type);

-- =============================================
-- PHASE 6: FILE STORAGE
-- Storage Buckets
-- =============================================

-- 6.1 Create car_images bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'car_images',
  'car_images',
  false,
  10485760, -- 10MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
);

-- 6.2 Create dealership_assets bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'dealership_assets',
  'dealership_assets',
  false,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
);

-- 6.3 Create contracts bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contracts',
  'contracts',
  false,
  20971520, -- 20MB limit
  ARRAY['application/pdf']
);

-- =============================================
-- PHASE 7: HELPER FUNCTIONS & TRIGGERS
-- Automatic Timestamps and Utilities
-- =============================================

-- 7.1 Create updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 7.2 Apply updated_at triggers to all relevant tables
CREATE TRIGGER update_dealerships_updated_at
  BEFORE UPDATE ON public.dealerships
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_cars_updated_at
  BEFORE UPDATE ON public.cars
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_sales_pipeline_updated_at
  BEFORE UPDATE ON public.sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_contracts_updated_at
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_dealership_settings_updated_at
  BEFORE UPDATE ON public.dealership_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 7.3 Create helper function to get user role in a dealership
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
  LIMIT 1
$$;

-- 7.4 Create helper function to check if user can manage users (owners only)
CREATE OR REPLACE FUNCTION public.can_manage_users(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'saas_admin') OR public.has_role(_user_id, 'owner')
$$;