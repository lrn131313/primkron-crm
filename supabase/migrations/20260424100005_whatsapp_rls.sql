-- WhatsApp integration — Phase 1, step 6: Row-Level Security
--
-- Uses existing helpers:
--   public.get_my_dealership_id() — current user's dealership
--   public.is_owner_or_admin()    — true for owner + saas_admin roles
--   public.has_role(uid, role)    — explicit role check
--
-- Write paths (INSERT/UPDATE/DELETE) are via edge functions with service role
-- where possible; UI-driven writes (assign agent, matrix toggles) get explicit policies.

-- =====================================================
-- Enable RLS on all new tables
-- =====================================================
ALTER TABLE public.whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_agent_number_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_optin_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_webhook_dlq ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- whatsapp_accounts
-- =====================================================
CREATE POLICY "whatsapp_accounts_read_dealership"
  ON public.whatsapp_accounts FOR SELECT
  USING (dealership_id = public.get_my_dealership_id());

CREATE POLICY "whatsapp_accounts_write_admin"
  ON public.whatsapp_accounts FOR INSERT
  WITH CHECK (
    dealership_id = public.get_my_dealership_id()
    AND public.is_owner_or_admin()
  );

CREATE POLICY "whatsapp_accounts_update_admin"
  ON public.whatsapp_accounts FOR UPDATE
  USING (
    dealership_id = public.get_my_dealership_id()
    AND public.is_owner_or_admin()
  );

CREATE POLICY "whatsapp_accounts_delete_admin"
  ON public.whatsapp_accounts FOR DELETE
  USING (
    dealership_id = public.get_my_dealership_id()
    AND public.is_owner_or_admin()
  );

-- =====================================================
-- whatsapp_phone_numbers
-- =====================================================
CREATE POLICY "whatsapp_phone_numbers_read_dealership"
  ON public.whatsapp_phone_numbers FOR SELECT
  USING (
    account_id IN (
      SELECT id FROM public.whatsapp_accounts
      WHERE dealership_id = public.get_my_dealership_id()
    )
  );

CREATE POLICY "whatsapp_phone_numbers_write_admin"
  ON public.whatsapp_phone_numbers FOR ALL
  USING (
    account_id IN (
      SELECT id FROM public.whatsapp_accounts
      WHERE dealership_id = public.get_my_dealership_id()
    )
    AND public.is_owner_or_admin()
  )
  WITH CHECK (
    account_id IN (
      SELECT id FROM public.whatsapp_accounts
      WHERE dealership_id = public.get_my_dealership_id()
    )
    AND public.is_owner_or_admin()
  );

-- =====================================================
-- whatsapp_conversations
-- Agent sees conversations on numbers he has explicit access to
-- OR where he is the default_assigned_agent of a dedicated number.
-- Admins see everything in the dealership.
-- =====================================================
CREATE POLICY "whatsapp_conversations_read"
  ON public.whatsapp_conversations FOR SELECT
  USING (
    deleted_at IS NULL
    AND phone_number_id IN (
      SELECT pn.id
      FROM public.whatsapp_phone_numbers pn
      JOIN public.whatsapp_accounts a ON a.id = pn.account_id
      LEFT JOIN public.whatsapp_agent_number_access ana
        ON ana.phone_number_id = pn.id AND ana.agent_id = auth.uid()
      WHERE a.dealership_id = public.get_my_dealership_id()
        AND (
          public.is_owner_or_admin()
          OR ana.agent_id IS NOT NULL
          OR pn.default_assigned_agent_id = auth.uid()
        )
    )
  );

-- UPDATE: agents with can_send can change assigned_agent, mark read, etc.
CREATE POLICY "whatsapp_conversations_update"
  ON public.whatsapp_conversations FOR UPDATE
  USING (
    phone_number_id IN (
      SELECT pn.id
      FROM public.whatsapp_phone_numbers pn
      JOIN public.whatsapp_accounts a ON a.id = pn.account_id
      LEFT JOIN public.whatsapp_agent_number_access ana
        ON ana.phone_number_id = pn.id AND ana.agent_id = auth.uid()
      WHERE a.dealership_id = public.get_my_dealership_id()
        AND (
          public.is_owner_or_admin()
          OR (ana.agent_id IS NOT NULL AND ana.can_send)
          OR pn.default_assigned_agent_id = auth.uid()
        )
    )
  );

-- =====================================================
-- whatsapp_messages
-- Read: cascades via conversation RLS (which already enforces access).
-- Insert/update only via service role (edge functions) — no UI policy.
-- =====================================================
CREATE POLICY "whatsapp_messages_read"
  ON public.whatsapp_messages FOR SELECT
  USING (
    conversation_id IN (
      SELECT id FROM public.whatsapp_conversations
    )
  );

-- Agents need to UPDATE read_in_crm_at when opening a conversation in the UI
CREATE POLICY "whatsapp_messages_update_read_marker"
  ON public.whatsapp_messages FOR UPDATE
  USING (
    conversation_id IN (
      SELECT id FROM public.whatsapp_conversations
    )
  );

-- =====================================================
-- whatsapp_templates: dealership-wide read; admin writes via service role
-- =====================================================
CREATE POLICY "whatsapp_templates_read_dealership"
  ON public.whatsapp_templates FOR SELECT
  USING (
    account_id IN (
      SELECT id FROM public.whatsapp_accounts
      WHERE dealership_id = public.get_my_dealership_id()
    )
  );

-- =====================================================
-- whatsapp_agent_number_access: admin manages matrix; agents read own rows
-- =====================================================
CREATE POLICY "whatsapp_agent_number_access_read_own"
  ON public.whatsapp_agent_number_access FOR SELECT
  USING (
    agent_id = auth.uid()
    OR (
      public.is_owner_or_admin()
      AND phone_number_id IN (
        SELECT pn.id
        FROM public.whatsapp_phone_numbers pn
        JOIN public.whatsapp_accounts a ON a.id = pn.account_id
        WHERE a.dealership_id = public.get_my_dealership_id()
      )
    )
  );

CREATE POLICY "whatsapp_agent_number_access_admin_write"
  ON public.whatsapp_agent_number_access FOR ALL
  USING (
    public.is_owner_or_admin()
    AND phone_number_id IN (
      SELECT pn.id
      FROM public.whatsapp_phone_numbers pn
      JOIN public.whatsapp_accounts a ON a.id = pn.account_id
      WHERE a.dealership_id = public.get_my_dealership_id()
    )
  )
  WITH CHECK (
    public.is_owner_or_admin()
    AND phone_number_id IN (
      SELECT pn.id
      FROM public.whatsapp_phone_numbers pn
      JOIN public.whatsapp_accounts a ON a.id = pn.account_id
      WHERE a.dealership_id = public.get_my_dealership_id()
    )
  );

-- =====================================================
-- whatsapp_audit_log: dealership members can read; writes via service role
-- =====================================================
CREATE POLICY "whatsapp_audit_log_read_dealership"
  ON public.whatsapp_audit_log FOR SELECT
  USING (dealership_id = public.get_my_dealership_id());

-- =====================================================
-- whatsapp_optin_log: inherits conversation RLS
-- =====================================================
CREATE POLICY "whatsapp_optin_log_read"
  ON public.whatsapp_optin_log FOR SELECT
  USING (
    conversation_id IN (
      SELECT id FROM public.whatsapp_conversations
    )
  );

-- =====================================================
-- whatsapp_webhook_events + whatsapp_webhook_dlq:
-- Admin debugging read only; writes via service role only.
-- =====================================================
CREATE POLICY "whatsapp_webhook_events_admin_read"
  ON public.whatsapp_webhook_events FOR SELECT
  USING (public.is_owner_or_admin());

CREATE POLICY "whatsapp_webhook_dlq_admin_read"
  ON public.whatsapp_webhook_dlq FOR SELECT
  USING (public.is_owner_or_admin());
