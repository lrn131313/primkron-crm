-- ============================================================================
-- SERVICE MODULE: service_orders, service_items, service_parts
-- ============================================================================

-- 1. SERVICE ORDERS (comenzi de service)
CREATE TABLE IF NOT EXISTS public.service_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE RESTRICT,
  mechanic_id UUID,
  created_by UUID NOT NULL,

  -- Explicit FK names for PostgREST disambiguation (two FKs to profiles)
  CONSTRAINT fk_service_order_mechanic FOREIGN KEY (mechanic_id) REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT fk_service_order_creator FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE RESTRICT,

  -- Status & Priority
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'in_progress', 'awaiting_parts', 'completed', 'cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),

  -- Dates
  reception_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  estimated_completion TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,

  -- Vehicle state at reception
  km_at_reception INTEGER,

  -- Financials (RON)
  labor_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  parts_total NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,

  -- Notes
  client_request TEXT,
  internal_notes TEXT,

  -- Warranty
  warranty_until TIMESTAMPTZ,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Unique order number per dealership
  UNIQUE(dealership_id, order_number)
);

-- 2. SERVICE ITEMS (lucrări / manoperă)
CREATE TABLE IF NOT EXISTS public.service_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'labor'
    CHECK (item_type IN ('labor', 'diagnostic', 'inspection', 'other')),
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_price NUMERIC(12,2) NOT NULL GENERATED ALWAYS AS (quantity * unit_price) STORED,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. SERVICE PARTS (piese)
CREATE TABLE IF NOT EXISTS public.service_parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id UUID NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  part_name TEXT NOT NULL,
  part_number TEXT,
  quantity NUMERIC(10,2) NOT NULL DEFAULT 1,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_price NUMERIC(12,2) NOT NULL GENERATED ALWAYS AS (quantity * unit_price) STORED,
  supplier TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_service_orders_dealership ON public.service_orders(dealership_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_customer ON public.service_orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_car ON public.service_orders(car_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_mechanic ON public.service_orders(mechanic_id);
CREATE INDEX IF NOT EXISTS idx_service_orders_status ON public.service_orders(dealership_id, status);
CREATE INDEX IF NOT EXISTS idx_service_orders_reception ON public.service_orders(reception_date DESC);
CREATE INDEX IF NOT EXISTS idx_service_items_order ON public.service_items(service_order_id);
CREATE INDEX IF NOT EXISTS idx_service_parts_order ON public.service_parts(service_order_id);

-- ============================================================================
-- AUTO-INCREMENT ORDER NUMBER: SR-{YEAR}-{NNNN}
-- ============================================================================
CREATE OR REPLACE FUNCTION public.generate_service_order_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_year TEXT;
  next_seq INTEGER;
BEGIN
  current_year := to_char(now(), 'YYYY');

  -- Advisory lock per dealership to prevent race conditions
  PERFORM pg_advisory_xact_lock(hashtext('service_order_' || NEW.dealership_id::text));

  SELECT COALESCE(MAX(
    CAST(SUBSTRING(order_number FROM 'SR-' || current_year || '-(\d+)') AS INTEGER)
  ), 0) + 1
  INTO next_seq
  FROM public.service_orders
  WHERE dealership_id = NEW.dealership_id
    AND order_number LIKE 'SR-' || current_year || '-%';

  NEW.order_number := 'SR-' || current_year || '-' || LPAD(next_seq::TEXT, 4, '0');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_service_order_number ON public.service_orders;
CREATE TRIGGER trg_service_order_number
  BEFORE INSERT ON public.service_orders
  FOR EACH ROW
  WHEN (NEW.order_number IS NULL OR NEW.order_number = '')
  EXECUTE FUNCTION public.generate_service_order_number();

-- ============================================================================
-- AUTO-UPDATE updated_at
-- ============================================================================
DROP TRIGGER IF EXISTS trg_service_orders_updated_at ON public.service_orders;
CREATE TRIGGER trg_service_orders_updated_at
  BEFORE UPDATE ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================================
-- AUTO-RECALCULATE TOTALS when items/parts change
-- ============================================================================
CREATE OR REPLACE FUNCTION public.recalc_service_order_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  order_id UUID;
  new_labor NUMERIC(12,2);
  new_parts NUMERIC(12,2);
BEGIN
  -- NEW is not assigned on DELETE, so use TG_OP to pick the right record
  IF TG_OP = 'DELETE' THEN
    order_id := OLD.service_order_id;
  ELSE
    order_id := NEW.service_order_id;
  END IF;

  -- Lock the parent row to prevent concurrent recalc race conditions
  PERFORM 1 FROM service_orders WHERE id = order_id FOR UPDATE;

  SELECT COALESCE(SUM(total_price), 0) INTO new_labor
  FROM public.service_items WHERE service_order_id = order_id;

  SELECT COALESCE(SUM(total_price), 0) INTO new_parts
  FROM public.service_parts WHERE service_order_id = order_id;

  UPDATE public.service_orders
  SET labor_total = new_labor,
      parts_total = new_parts,
      total_amount = new_labor + new_parts
  WHERE id = order_id;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_recalc_on_items ON public.service_items;
CREATE TRIGGER trg_recalc_on_items
  AFTER INSERT OR UPDATE OR DELETE ON public.service_items
  FOR EACH ROW
  EXECUTE FUNCTION public.recalc_service_order_totals();

DROP TRIGGER IF EXISTS trg_recalc_on_parts ON public.service_parts;
CREATE TRIGGER trg_recalc_on_parts
  AFTER INSERT OR UPDATE OR DELETE ON public.service_parts
  FOR EACH ROW
  EXECUTE FUNCTION public.recalc_service_order_totals();

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_parts ENABLE ROW LEVEL SECURITY;

-- service_orders: users see only their dealership's orders
CREATE POLICY "service_orders_select" ON public.service_orders
  FOR SELECT USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "service_orders_insert" ON public.service_orders
  FOR INSERT WITH CHECK (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "service_orders_update" ON public.service_orders
  FOR UPDATE USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "service_orders_delete" ON public.service_orders
  FOR DELETE USING (
    dealership_id IN (
      SELECT dealership_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- service_items: access through parent order (RLS on service_orders handles dealership check)
CREATE POLICY "service_items_select" ON public.service_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  );

CREATE POLICY "service_items_insert" ON public.service_items
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  );

CREATE POLICY "service_items_update" ON public.service_items
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  );

CREATE POLICY "service_items_delete" ON public.service_items
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  );

-- service_parts: same pattern as items
CREATE POLICY "service_parts_select" ON public.service_parts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  );

CREATE POLICY "service_parts_insert" ON public.service_parts
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  );

CREATE POLICY "service_parts_update" ON public.service_parts
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  );

CREATE POLICY "service_parts_delete" ON public.service_parts
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  );
