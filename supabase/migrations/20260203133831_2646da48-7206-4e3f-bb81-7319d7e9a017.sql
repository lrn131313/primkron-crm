-- =============================================
-- PHASE 1: CORE FOUNDATION
-- Role System, Dealerships, Profiles
-- =============================================

-- 1.1 Create Role Enum Type
CREATE TYPE public.app_role AS ENUM ('saas_admin', 'owner', 'agent');

-- 1.2 Create User Roles Table (Security First)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 1.3 Create Dealerships Table (Primary Tenant)
CREATE TABLE public.dealerships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  
  -- Basic Info
  company_name TEXT NOT NULL,
  cui TEXT UNIQUE NOT NULL,
  reg_commerce TEXT,
  
  -- Contact Details
  email TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  city TEXT,
  county TEXT,
  country TEXT DEFAULT 'Romania',
  
  -- Subscription Management
  subscription_status TEXT CHECK (subscription_status IN ('trial', 'active', 'suspended', 'cancelled')) DEFAULT 'trial',
  subscription_plan TEXT CHECK (subscription_plan IN ('basic', 'premium', 'enterprise')) DEFAULT 'basic',
  subscription_start_date TIMESTAMPTZ,
  subscription_end_date TIMESTAMPTZ,
  
  -- Settings Change Approval (fraud prevention)
  pending_settings_change JSONB,
  settings_change_requested_at TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- Enable RLS on dealerships
ALTER TABLE public.dealerships ENABLE ROW LEVEL SECURITY;

-- Indexes for dealerships
CREATE INDEX idx_dealerships_cui ON public.dealerships(cui);
CREATE INDEX idx_dealerships_subscription_status ON public.dealerships(subscription_status);
CREATE INDEX idx_dealerships_deleted_at ON public.dealerships(deleted_at) WHERE deleted_at IS NULL;

-- 1.4 Create Profiles Table (Links to auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  dealership_id UUID REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Basic Info
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  
  -- Profile
  avatar_url TEXT,
  position TEXT,
  
  -- Status
  is_active BOOLEAN DEFAULT true,
  last_login TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES public.profiles(id)
);

-- Enable RLS on profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Indexes for profiles
CREATE INDEX idx_profiles_dealership ON public.profiles(dealership_id);
CREATE INDEX idx_profiles_email ON public.profiles(email);

-- 1.5 Security Definer Functions for Role Checking

-- Check if user has a specific role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Check if user is SaaS admin
CREATE OR REPLACE FUNCTION public.is_saas_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'saas_admin')
$$;

-- Get user's dealership_id
CREATE OR REPLACE FUNCTION public.get_user_dealership_id(_user_id UUID)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dealership_id
  FROM public.profiles
  WHERE id = _user_id
$$;

-- Check if user belongs to a dealership
CREATE OR REPLACE FUNCTION public.user_belongs_to_dealership(_user_id UUID, _dealership_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = _user_id
      AND dealership_id = _dealership_id
  )
$$;