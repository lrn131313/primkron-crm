-- Communication log types
CREATE TABLE IF NOT EXISTS public.communication_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  agent_id UUID NOT NULL REFERENCES public.profiles(id),
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  channel TEXT NOT NULL CHECK (channel IN ('phone', 'sms', 'email', 'whatsapp', 'in_person', 'other')),
  subject TEXT,
  body_preview TEXT,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'scheduled', 'failed', 'no_answer', 'busy', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  duration_seconds INT,
  is_manual BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_comm_logs_customer ON public.communication_logs(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comm_logs_sale ON public.communication_logs(sale_id) WHERE sale_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_comm_logs_dealership ON public.communication_logs(dealership_id);

-- RLS
ALTER TABLE public.communication_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "comm_logs_select" ON public.communication_logs
  FOR SELECT USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "comm_logs_insert" ON public.communication_logs
  FOR INSERT WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "comm_logs_update" ON public.communication_logs
  FOR UPDATE USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "comm_logs_delete" ON public.communication_logs
  FOR DELETE USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- Updated_at trigger
CREATE TRIGGER trg_comm_logs_updated_at
  BEFORE UPDATE ON public.communication_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
