-- Drop old invoices table if it exists (from previous incomplete migration)
DROP TABLE IF EXISTS public.invoice_lines CASCADE;
DROP TABLE IF EXISTS public.invoices CASCADE;

-- Invoices table for e-Factura
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id),
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.customers(id),
  branch_id UUID REFERENCES public.branches(id),

  -- Invoice identification
  invoice_number TEXT NOT NULL,
  invoice_type TEXT NOT NULL DEFAULT 'standard' CHECK (invoice_type IN ('standard', 'advance', 'storno', 'proforma')),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  currency TEXT NOT NULL DEFAULT 'RON',

  -- Supplier snapshot (dealership data at invoice time)
  supplier_name TEXT NOT NULL,
  supplier_cui TEXT NOT NULL,
  supplier_reg_com TEXT,
  supplier_address TEXT,
  supplier_city TEXT,
  supplier_county TEXT,
  supplier_iban TEXT,
  supplier_bank TEXT,
  supplier_phone TEXT,
  supplier_email TEXT,

  -- Customer snapshot
  customer_name TEXT NOT NULL,
  customer_cui TEXT,
  customer_cnp TEXT,
  customer_address TEXT,
  customer_city TEXT,
  customer_county TEXT,
  customer_phone TEXT,
  customer_email TEXT,

  -- Totals
  total_without_vat NUMERIC NOT NULL DEFAULT 0,
  vat_total NUMERIC NOT NULL DEFAULT 0,
  total_with_vat NUMERIC NOT NULL DEFAULT 0,

  -- Payment
  payment_method TEXT,
  payment_terms TEXT,

  -- ANAF e-Factura status
  anaf_status TEXT NOT NULL DEFAULT 'draft' CHECK (anaf_status IN ('draft', 'xml_generated', 'sent', 'accepted', 'rejected', 'error')),
  anaf_upload_time TIMESTAMPTZ,
  anaf_index_incarcare TEXT,
  anaf_error_message TEXT,

  -- Notes
  notes TEXT,

  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Invoice lines
CREATE TABLE IF NOT EXISTS public.invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  line_no INT NOT NULL,
  description TEXT NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 1,
  unit_code TEXT NOT NULL DEFAULT 'BUC',
  unit_price NUMERIC NOT NULL,
  discount_amount NUMERIC DEFAULT 0,
  line_total NUMERIC NOT NULL,
  vat_rate NUMERIC NOT NULL DEFAULT 19,
  vat_amount NUMERIC NOT NULL DEFAULT 0,
  vin TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_invoices_dealership ON public.invoices(dealership_id, issue_date DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_sale ON public.invoices(sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON public.invoice_lines(invoice_id);

-- RLS
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_lines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "invoices_select" ON public.invoices
  FOR SELECT USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "invoices_insert" ON public.invoices
  FOR INSERT WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "invoices_update" ON public.invoices
  FOR UPDATE USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "invoices_delete" ON public.invoices
  FOR DELETE USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

CREATE POLICY "invoice_lines_select" ON public.invoice_lines
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_lines.invoice_id
      AND i.dealership_id = public.get_user_dealership_id(auth.uid()))
  );

CREATE POLICY "invoice_lines_manage" ON public.invoice_lines
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.invoices i WHERE i.id = invoice_lines.invoice_id
      AND i.dealership_id = public.get_user_dealership_id(auth.uid()))
  );

-- Updated_at trigger
CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
