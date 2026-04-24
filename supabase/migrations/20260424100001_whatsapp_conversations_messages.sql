-- WhatsApp integration — Phase 1, step 2: conversations + messages
-- Includes monotonic status_rank guard for idempotent webhook replay.

-- =====================================================
-- whatsapp_conversations: one row per (phone_number_id, customer_phone)
-- =====================================================
CREATE TABLE public.whatsapp_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number_id UUID NOT NULL REFERENCES public.whatsapp_phone_numbers(id) ON DELETE CASCADE,

  customer_phone_e164 TEXT NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  assigned_agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

  status TEXT NOT NULL CHECK (status IN ('open', 'closed', 'archived')) DEFAULT 'open',
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_message_preview TEXT,
  window_expires_at TIMESTAMPTZ,                 -- 24h service window; null = never opened

  deleted_at TIMESTAMPTZ,                        -- GDPR soft-delete

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE (phone_number_id, customer_phone_e164)
);

-- Keyset pagination index for conversation list
CREATE INDEX idx_whatsapp_conversations_keyset
  ON public.whatsapp_conversations(phone_number_id, last_message_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_whatsapp_conversations_customer
  ON public.whatsapp_conversations(customer_id)
  WHERE customer_id IS NOT NULL;

CREATE INDEX idx_whatsapp_conversations_assigned
  ON public.whatsapp_conversations(assigned_agent_id)
  WHERE assigned_agent_id IS NOT NULL;

CREATE TRIGGER trg_whatsapp_conversations_updated_at
  BEFORE UPDATE ON public.whatsapp_conversations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.whatsapp_conversations IS 'One row per (phone_number_id, customer_phone_e164) pair.';
COMMENT ON COLUMN public.whatsapp_conversations.window_expires_at IS 'End of Meta 24h service window after last inbound message. When null or < now(), only approved template messages can be sent.';

-- =====================================================
-- whatsapp_messages: one row per WA message (inbound or outbound)
-- =====================================================
CREATE TABLE public.whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.whatsapp_conversations(id) ON DELETE CASCADE,

  external_id TEXT,                              -- Meta message ID
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  type TEXT NOT NULL CHECK (type IN (
    'text', 'image', 'video', 'audio', 'document', 'location',
    'contacts', 'sticker', 'reaction', 'template', 'interactive'
  )),

  body_text TEXT,
  media_id TEXT,
  media_mime TEXT,
  media_sha256 TEXT,
  storage_path TEXT,                             -- path in whatsapp-media bucket

  reply_to_external_id TEXT,
  reaction_emoji TEXT,                           -- populated only when type='reaction'

  template_name TEXT,
  template_language TEXT,
  interactive_payload JSONB,

  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'delivered', 'read', 'failed')) DEFAULT 'pending',
  status_rank INT NOT NULL DEFAULT 0,            -- 0=pending, 1=sent, 2=delivered, 3=read, 4=failed
  error_code TEXT,
  error_message TEXT,
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,

  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),  -- message timestamp from provider
  read_in_crm_at TIMESTAMPTZ,                    -- when agent opened this message in CRM

  sender_agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  raw_payload JSONB,                             -- provider-shaped; forensics only, never consumed by UI

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_whatsapp_messages_external
  ON public.whatsapp_messages(external_id)
  WHERE external_id IS NOT NULL;

CREATE INDEX idx_whatsapp_messages_conversation
  ON public.whatsapp_messages(conversation_id, timestamp DESC);

CREATE INDEX idx_whatsapp_messages_pending_retry
  ON public.whatsapp_messages(next_retry_at)
  WHERE status IN ('pending', 'failed') AND retry_count < 5;

CREATE INDEX idx_whatsapp_messages_unread_inbound
  ON public.whatsapp_messages(conversation_id)
  WHERE direction = 'in' AND read_in_crm_at IS NULL;

-- =====================================================
-- Monotonic status_rank guard: status can only advance forward.
-- Late webhooks (delivered arriving after read) must not regress the row.
-- =====================================================
CREATE OR REPLACE FUNCTION public.whatsapp_messages_enforce_status_rank()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status_rank < OLD.status_rank THEN
    -- Reject regression: preserve current status/status_rank/*_at; keep other columns from NEW
    NEW.status := OLD.status;
    NEW.status_rank := OLD.status_rank;
    NEW.sent_at := COALESCE(NEW.sent_at, OLD.sent_at);
    NEW.delivered_at := COALESCE(NEW.delivered_at, OLD.delivered_at);
    NEW.read_at := COALESCE(NEW.read_at, OLD.read_at);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_whatsapp_messages_status_monotonic
  BEFORE UPDATE OF status, status_rank ON public.whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION public.whatsapp_messages_enforce_status_rank();

COMMENT ON FUNCTION public.whatsapp_messages_enforce_status_rank IS 'Guards whatsapp_messages against status regression from out-of-order Meta webhook delivery.';
