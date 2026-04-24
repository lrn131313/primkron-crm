-- WhatsApp integration — Phase 1, step 3: templates, audit, opt-in, webhook plumbing

-- =====================================================
-- whatsapp_templates: sync of Meta-approved message templates
-- =====================================================
CREATE TABLE public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.whatsapp_accounts(id) ON DELETE CASCADE,

  name TEXT NOT NULL,
  language TEXT NOT NULL,                        -- e.g. ro, en_US
  category TEXT NOT NULL CHECK (category IN ('marketing', 'utility', 'authentication')),
  status TEXT NOT NULL CHECK (status IN ('approved', 'pending', 'rejected', 'paused')) DEFAULT 'pending',
  rejection_reason TEXT,

  body TEXT NOT NULL,
  header_type TEXT CHECK (header_type IN ('text', 'image', 'video', 'document', 'location')),
  buttons JSONB,                                 -- quick_reply + url CTAs
  variables_count INT NOT NULL DEFAULT 0,

  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (account_id, name, language)
);

CREATE INDEX idx_whatsapp_templates_account_approved
  ON public.whatsapp_templates(account_id)
  WHERE status = 'approved';

-- =====================================================
-- whatsapp_audit_log: every agent/admin/system action
-- =====================================================
CREATE TABLE public.whatsapp_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

  action TEXT NOT NULL CHECK (action IN (
    'send', 'assign', 'template_use', 'onboard', 'disconnect', 'token_rotate', 'purge'
  )),
  target_table TEXT,
  target_id UUID,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_whatsapp_audit_log_dealership
  ON public.whatsapp_audit_log(dealership_id, created_at DESC);
CREATE INDEX idx_whatsapp_audit_log_actor
  ON public.whatsapp_audit_log(actor_id, created_at DESC)
  WHERE actor_id IS NOT NULL;

-- =====================================================
-- whatsapp_optin_log: GDPR / Meta opt-in evidence per conversation
-- =====================================================
CREATE TABLE public.whatsapp_optin_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,

  optin_source TEXT NOT NULL CHECK (optin_source IN (
    'inbound_first_message', 'manual', 'import_history'
  )),
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb    -- e.g. first inbound message snippet, admin note
);

CREATE INDEX idx_whatsapp_optin_log_conversation
  ON public.whatsapp_optin_log(conversation_id);

-- =====================================================
-- whatsapp_webhook_events: idempotency dedup for Meta webhook retries
-- =====================================================
CREATE TABLE public.whatsapp_webhook_events (
  event_id TEXT PRIMARY KEY,                     -- Meta event ID (or synthesized hash for dev)
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  payload JSONB NOT NULL
);

CREATE INDEX idx_whatsapp_webhook_events_unprocessed
  ON public.whatsapp_webhook_events(received_at)
  WHERE processed_at IS NULL;

COMMENT ON TABLE public.whatsapp_webhook_events IS 'Idempotency ledger. INSERT ON CONFLICT DO NOTHING guards against Meta webhook replay. Purge rows older than 30 days via scheduled job.';

-- =====================================================
-- whatsapp_webhook_dlq: dead-letter queue for webhook processing failures
-- =====================================================
CREATE TABLE public.whatsapp_webhook_dlq (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  error_message TEXT NOT NULL,
  attempts INT NOT NULL DEFAULT 1,
  first_failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_whatsapp_webhook_dlq_event ON public.whatsapp_webhook_dlq(event_id);
