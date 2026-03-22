-- Automation rules table
CREATE TABLE IF NOT EXISTS public.automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id),
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN (
    'sale_created', 'sale_status_changed', 'test_drive_missed',
    'payment_overdue', 'customer_birthday', 'itp_expiring',
    'rca_expiring', 'lease_expiring'
  )),
  conditions JSONB,
  task_title_template TEXT NOT NULL,
  task_description_template TEXT,
  due_in_days INT NOT NULL DEFAULT 1,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  assign_to_agent BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_automation_rules_dealership ON public.automation_rules(dealership_id, is_active);

-- RLS
ALTER TABLE public.automation_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "automation_rules_select" ON public.automation_rules
  FOR SELECT USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "automation_rules_manage" ON public.automation_rules
  FOR ALL USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- Updated_at trigger
CREATE TRIGGER trg_automation_rules_updated_at
  BEFORE UPDATE ON public.automation_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed default rules (common for Romanian dealerships)
INSERT INTO public.automation_rules (dealership_id, name, trigger_type, task_title_template, task_description_template, due_in_days, priority)
SELECT
  d.id,
  rule.name,
  rule.trigger_type,
  rule.title,
  rule.description,
  rule.due_days,
  rule.priority
FROM public.dealerships d
CROSS JOIN (VALUES
  ('Follow-up test drive', 'test_drive_missed', 'Follow-up: Test drive ratat - {{customer_name}}', 'Clientul nu s-a prezentat la test drive. Contactează pentru reprogramare.', 1, 'high'),
  ('Reminder ITP', 'itp_expiring', 'ITP expiră - {{car_label}}', 'ITP-ul pentru {{car_label}} expiră în curând. Contactează clientul.', -30, 'normal'),
  ('Reminder RCA', 'rca_expiring', 'RCA expiră - {{car_label}}', 'RCA pentru {{car_label}} expiră în curând. Contactează clientul.', -14, 'normal'),
  ('Follow-up plată restantă', 'payment_overdue', 'Plată restantă - {{customer_name}}', 'Clientul are o plată restantă. Verifică situația.', 3, 'high')
) AS rule(name, trigger_type, title, description, due_days, priority);
