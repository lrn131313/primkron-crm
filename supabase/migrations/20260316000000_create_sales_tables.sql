-- ============================================================================
-- SALES MODULE: Faza 1 — Tabele, indexes, constraints
-- ============================================================================

-- 1. SALES (vânzări & livrări)
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,

  -- Legături
  pipeline_deal_id UUID REFERENCES public.sales_pipeline(id) ON DELETE SET NULL,
  car_id UUID REFERENCES public.cars(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  agent_id UUID NOT NULL,

  -- Explicit FK names for PostgREST disambiguation
  CONSTRAINT fk_sale_agent FOREIGN KEY (agent_id) REFERENCES public.profiles(id),

  -- Status principal (single source of truth)
  status TEXT NOT NULL DEFAULT 'waiting_payment'
    CHECK (status IN (
      'waiting_payment',
      'preparation',
      'documents',
      'ready',
      'delivered',
      'cancelled'
    )),

  -- Substatus paralele (JSONB)
  substatus JSONB NOT NULL DEFAULT '{
    "financial": "unpaid",
    "preparation": "not_started",
    "documents": "not_started"
  }'::jsonb,

  -- Financiar (sumar — derivat din sale_payments, actualizat via trigger)
  sale_price NUMERIC(12,2) NOT NULL CHECK (sale_price >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  total_paid NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_paid >= 0),
  remaining_amount NUMERIC(12,2),
  payment_method TEXT CHECK (payment_method IN (
    'cash', 'bank_transfer', 'financing', 'leasing', 'card', 'mixed'
  )),

  -- Checklist pre-livrare (booleans — DB-enforced)
  pdi_done BOOLEAN NOT NULL DEFAULT false,
  detailing_done BOOLEAN NOT NULL DEFAULT false,
  rca_issued BOOLEAN NOT NULL DEFAULT false,
  invoice_issued BOOLEAN NOT NULL DEFAULT false,
  plates_done BOOLEAN NOT NULL DEFAULT false,
  handover_signed BOOLEAN NOT NULL DEFAULT false,

  -- Lifecycle timestamps (pt KPI & SLA)
  contract_signed_at TIMESTAMPTZ,
  first_payment_at TIMESTAMPTZ,
  fully_paid_at TIMESTAMPTZ,
  prep_started_at TIMESTAMPTZ,
  prep_completed_at TIMESTAMPTZ,
  docs_started_at TIMESTAMPTZ,
  docs_completed_at TIMESTAMPTZ,
  estimated_delivery_date DATE,
  actual_delivery_date DATE,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,

  -- Trade-in
  trade_in_car_id UUID,
  CONSTRAINT fk_sale_trade_in_car FOREIGN KEY (trade_in_car_id) REFERENCES public.cars(id) ON DELETE SET NULL,
  trade_in_value NUMERIC(12,2) CHECK (trade_in_value >= 0),

  -- Tip vânzare & marketing
  sale_type TEXT DEFAULT 'retail' CHECK (sale_type IN (
    'retail', 'fleet', 'trade_in', 'buy_back', 'demo', 'internal'
  )),
  lead_source TEXT,
  referred_by_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,

  -- Livrare
  delivery_type TEXT DEFAULT 'dealership' CHECK (delivery_type IN (
    'dealership', 'home_delivery', 'transport'
  )),
  delivery_address TEXT,
  delivery_notes TEXT,

  -- Multi-branch (FK când avem tabela branches)
  branch_id UUID,

  -- General
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Constraints
  CONSTRAINT unique_pipeline_deal UNIQUE (pipeline_deal_id),
  CONSTRAINT uq_sales_id_dealership UNIQUE (id, dealership_id),
  CONSTRAINT chk_trade_in_not_same_car CHECK (trade_in_car_id IS NULL OR trade_in_car_id != car_id)
);

-- Partial unique index: o singură vânzare activă per mașină
CREATE UNIQUE INDEX IF NOT EXISTS idx_sales_unique_active_car
  ON public.sales (car_id)
  WHERE status NOT IN ('delivered', 'cancelled') AND car_id IS NOT NULL;

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_sales_agent_status ON public.sales(agent_id, status, estimated_delivery_date);
CREATE INDEX IF NOT EXISTS idx_sales_customer ON public.sales(customer_id);
CREATE INDEX IF NOT EXISTS idx_sales_car ON public.sales(car_id);
CREATE INDEX IF NOT EXISTS idx_sales_status ON public.sales(dealership_id, status);
CREATE INDEX IF NOT EXISTS idx_sales_delivery ON public.sales(dealership_id, actual_delivery_date DESC);
CREATE INDEX IF NOT EXISTS idx_sales_created ON public.sales(dealership_id, created_at DESC);


-- 2. SALE PAYMENTS (tranșe plată)
CREATE TABLE IF NOT EXISTS public.sale_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL,
  sale_id UUID NOT NULL,

  -- Composite FK ensures payment belongs to same dealership as sale
  CONSTRAINT fk_sale_payment_sale FOREIGN KEY (sale_id, dealership_id)
    REFERENCES public.sales(id, dealership_id) ON DELETE CASCADE,

  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN (
    'cash', 'bank_transfer', 'financing', 'leasing', 'card'
  )),
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Tip: plată normală sau refund
  type TEXT NOT NULL DEFAULT 'payment' CHECK (type IN ('payment', 'refund')),

  -- Documente asociate
  receipt_number TEXT,
  invoice_number TEXT,
  notes TEXT,

  created_by UUID NOT NULL,
  CONSTRAINT fk_sale_payment_creator FOREIGN KEY (created_by) REFERENCES public.profiles(id),

  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sale_payments_sale ON public.sale_payments(sale_id, created_at);
CREATE INDEX IF NOT EXISTS idx_sale_payments_dealership ON public.sale_payments(dealership_id);


-- 3. ALTER tasks — adaugă FK către sales
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS related_sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_sale ON public.tasks(related_sale_id);


-- 4. ALTER cars.status CHECK — adaugă 'sold_pending'
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  -- Find the existing CHECK constraint on cars.status that contains 'available'
  SELECT con.conname INTO constraint_name
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attnum = ANY(con.conkey) AND att.attrelid = con.conrelid
  WHERE con.conrelid = 'public.cars'::regclass
    AND att.attname = 'status'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) LIKE '%available%'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.cars DROP CONSTRAINT ' || quote_ident(constraint_name);
  END IF;

  -- Fix any rows with invalid status before adding new constraint
  UPDATE public.cars SET status = 'available'
  WHERE status IS NOT NULL
    AND status NOT IN ('available', 'reserved', 'sold', 'in_transit', 'sold_pending');

  -- Recreate with sold_pending added
  ALTER TABLE public.cars ADD CONSTRAINT cars_status_check
    CHECK (status IN ('available', 'reserved', 'sold', 'in_transit', 'sold_pending'));
END $$;
