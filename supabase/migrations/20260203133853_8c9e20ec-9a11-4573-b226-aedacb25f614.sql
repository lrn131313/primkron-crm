-- =============================================
-- PHASE 2: INVENTORY MANAGEMENT
-- Cars and Car Images Tables
-- =============================================

-- 2.1 Create Cars Table (Vehicle Inventory)
CREATE TABLE public.cars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  
  -- Vehicle Identification
  vin TEXT NOT NULL,
  stock_number TEXT NOT NULL,
  
  -- Basic Vehicle Info
  year INTEGER NOT NULL,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  trim TEXT,
  body_type TEXT,
  
  -- Technical Specs
  engine TEXT,
  horsepower INTEGER,
  fuel_type TEXT,
  transmission TEXT,
  drivetrain TEXT,
  fuel_economy TEXT,
  
  -- Condition
  vehicle_condition TEXT CHECK (vehicle_condition IN ('new', 'used')) NOT NULL,
  mileage INTEGER,
  color_exterior TEXT,
  color_interior TEXT,
  
  -- Inventory Source
  country_of_origin TEXT,
  registered_in_romania BOOLEAN DEFAULT false,
  purchaser TEXT,
  supplier TEXT,
  
  -- Commercial Information
  invoice_number TEXT,
  invoice_date DATE,
  price_eur DECIMAL(10, 2),
  exchange_rate DECIMAL(6, 4),
  price_ron DECIMAL(10, 2),
  vat_deductible BOOLEAN DEFAULT false,
  
  -- Cost Breakdown
  cost_transport DECIMAL(10, 2) DEFAULT 0,
  cost_detailing DECIMAL(10, 2) DEFAULT 0,
  cost_tires DECIMAL(10, 2) DEFAULT 0,
  cost_maintenance DECIMAL(10, 2) DEFAULT 0,
  cost_reconditioning DECIMAL(10, 2) DEFAULT 0,
  cost_other DECIMAL(10, 2) DEFAULT 0,
  total_cost DECIMAL(10, 2) GENERATED ALWAYS AS (
    COALESCE(price_ron, 0) + COALESCE(cost_transport, 0) + COALESCE(cost_detailing, 0) + 
    COALESCE(cost_tires, 0) + COALESCE(cost_maintenance, 0) + 
    COALESCE(cost_reconditioning, 0) + COALESCE(cost_other, 0)
  ) STORED,
  
  -- Sales Pricing
  msrp DECIMAL(10, 2),
  list_price DECIMAL(10, 2) NOT NULL,
  
  -- Features
  features TEXT[],
  
  -- Status
  status TEXT CHECK (status IN ('available', 'reserved', 'sold', 'in_transit')) DEFAULT 'available',
  
  -- Location
  location_spot TEXT,
  
  -- Images
  primary_image_url TEXT,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  added_by UUID REFERENCES public.profiles(id),
  sold_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

-- Enable RLS on cars
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;

-- Indexes for cars
CREATE INDEX idx_cars_dealership ON public.cars(dealership_id);
CREATE INDEX idx_cars_vin ON public.cars(vin);
CREATE INDEX idx_cars_stock_number ON public.cars(dealership_id, stock_number);
CREATE INDEX idx_cars_status ON public.cars(dealership_id, status);
CREATE INDEX idx_cars_deleted_at ON public.cars(deleted_at) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_cars_unique_stock ON public.cars(dealership_id, stock_number) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_cars_unique_vin ON public.cars(dealership_id, vin) WHERE deleted_at IS NULL;

-- 2.2 Create Car Images Table
CREATE TABLE public.car_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
  
  image_url TEXT NOT NULL,
  display_order INTEGER DEFAULT 0,
  is_primary BOOLEAN DEFAULT false,
  
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on car_images
ALTER TABLE public.car_images ENABLE ROW LEVEL SECURITY;

-- Indexes for car_images
CREATE INDEX idx_car_images_car ON public.car_images(car_id);
CREATE INDEX idx_car_images_dealership ON public.car_images(dealership_id);