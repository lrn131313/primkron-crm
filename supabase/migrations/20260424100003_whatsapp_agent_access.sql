-- WhatsApp integration — Phase 1, step 4: agent access matrix
-- Controls which agents can read/send on which phone numbers.

CREATE TABLE public.whatsapp_agent_number_access (
  agent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  phone_number_id UUID NOT NULL REFERENCES public.whatsapp_phone_numbers(id) ON DELETE CASCADE,

  can_send BOOLEAN NOT NULL DEFAULT TRUE,
  can_assign BOOLEAN NOT NULL DEFAULT FALSE,

  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (agent_id, phone_number_id)
);

CREATE INDEX idx_whatsapp_agent_number_access_phone
  ON public.whatsapp_agent_number_access(phone_number_id);

COMMENT ON TABLE public.whatsapp_agent_number_access IS
  'Controls per-agent access to WhatsApp phone numbers. Admins of the dealership always have full access implicitly via RLS (no row required). Agents need an explicit row OR be the default_assigned_agent of a dedicated-mode number.';
