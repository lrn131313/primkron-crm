-- =============================================================================
-- Email Integration Phase 1 — Tables, RLS, Indexes, Templates
-- =============================================================================

-- 1. Notification types
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'email_received';
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'email_bounced';

-- 2. dealership_settings additions
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS email_provider TEXT CHECK (email_provider IN ('resend', 'gmail', 'outlook')),
  ADD COLUMN IF NOT EXISTS email_handle TEXT,
  ADD COLUMN IF NOT EXISTS email_provider_locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_activated_at TIMESTAMPTZ;

-- Unique handle across all dealerships
CREATE UNIQUE INDEX IF NOT EXISTS idx_dealership_settings_email_handle
  ON public.dealership_settings(email_handle) WHERE email_handle IS NOT NULL;

-- 3. email_accounts
CREATE TABLE public.email_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'gmail', 'outlook')),
  email_handle TEXT NOT NULL,
  display_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email_handle),
  UNIQUE(id, dealership_id)
);

CREATE INDEX idx_email_accounts_dealership ON public.email_accounts(dealership_id);
CREATE INDEX idx_email_accounts_user ON public.email_accounts(user_id) WHERE user_id IS NOT NULL;

-- 4. email_threads
CREATE TABLE public.email_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  account_id UUID NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  message_count INT NOT NULL DEFAULT 0,
  assigned_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(id, dealership_id),
  FOREIGN KEY (account_id, dealership_id) REFERENCES public.email_accounts(id, dealership_id)
);

CREATE INDEX idx_email_threads_account ON public.email_threads(account_id, last_message_at DESC);
CREATE INDEX idx_email_threads_customer ON public.email_threads(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_email_threads_assigned ON public.email_threads(assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;
CREATE INDEX idx_email_threads_dealership ON public.email_threads(dealership_id);

-- 5. email_thread_user_state (per-user read/star/archive)
CREATE TABLE public.email_thread_user_state (
  thread_id UUID NOT NULL REFERENCES public.email_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  is_starred BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (thread_id, user_id)
);

CREATE INDEX idx_email_thread_user_state_user ON public.email_thread_user_state(user_id, is_archived);

-- 6. emails
CREATE TABLE public.emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  thread_id UUID NOT NULL,
  account_id UUID NOT NULL REFERENCES public.email_accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_address TEXT NOT NULL,
  from_name TEXT,
  to_addresses TEXT[] NOT NULL,
  cc_addresses TEXT[],
  bcc_addresses TEXT[],
  subject TEXT NOT NULL,
  body_html TEXT,
  body_text TEXT,
  message_id TEXT UNIQUE,
  resend_message_id TEXT,
  in_reply_to TEXT,
  references_header TEXT,
  status TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('draft', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received')),
  sent_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  sender_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (thread_id, dealership_id) REFERENCES public.email_threads(id, dealership_id)
);

CREATE INDEX idx_emails_thread ON public.emails(thread_id, created_at);
CREATE INDEX idx_emails_message_id ON public.emails(message_id) WHERE message_id IS NOT NULL;
CREATE INDEX idx_emails_resend_id ON public.emails(resend_message_id) WHERE resend_message_id IS NOT NULL;
CREATE INDEX idx_emails_dealership ON public.emails(dealership_id);

-- 7. email_attachments
CREATE TABLE public.email_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id UUID NOT NULL REFERENCES public.emails(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  storage_filename TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_email_attachments_email ON public.email_attachments(email_id);

-- 8. email_templates
CREATE TABLE public.email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID REFERENCES public.dealerships(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  variables TEXT[] NOT NULL DEFAULT '{}',
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'offer', 'follow_up', 'welcome', 'test_drive', 'delivery', 'service')),
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. email_webhook_events (idempotency)
CREATE TABLE public.email_webhook_events (
  svix_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- 10. RLS
-- =============================================================================
ALTER TABLE public.email_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_thread_user_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;

-- email_accounts: SELECT all in dealership, INSERT/UPDATE only owner
CREATE POLICY "ea_select" ON public.email_accounts FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "ea_insert" ON public.email_accounts FOR INSERT
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

CREATE POLICY "ea_update" ON public.email_accounts FOR UPDATE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND (
      public.can_manage_users(auth.uid())
      OR user_id = auth.uid()
    )
  );

-- email_threads: agent sees own account + primary account, owner sees all
CREATE POLICY "et_select" ON public.email_threads FOR SELECT
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND (
      public.can_manage_users(auth.uid())
      OR account_id IN (
        SELECT id FROM public.email_accounts
        WHERE dealership_id = email_threads.dealership_id
        AND (user_id = auth.uid() OR is_primary = true)
      )
    )
  );

-- email_thread_user_state: own rows only
CREATE POLICY "etus_select" ON public.email_thread_user_state FOR SELECT
  USING (user_id = auth.uid() AND dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "etus_insert" ON public.email_thread_user_state FOR INSERT
  WITH CHECK (user_id = auth.uid() AND dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY "etus_update" ON public.email_thread_user_state FOR UPDATE
  USING (user_id = auth.uid() AND dealership_id = public.get_user_dealership_id(auth.uid()));

-- emails: based on thread access (same dealership)
CREATE POLICY "em_select" ON public.emails FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- email_attachments: based on email access
CREATE POLICY "eatt_select" ON public.email_attachments FOR SELECT
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- email_templates: dealership + system templates
CREATE POLICY "etpl_select" ON public.email_templates FOR SELECT
  USING (
    dealership_id IS NULL
    OR dealership_id = public.get_user_dealership_id(auth.uid())
  );

CREATE POLICY "etpl_insert" ON public.email_templates FOR INSERT
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

CREATE POLICY "etpl_update" ON public.email_templates FOR UPDATE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
    AND is_system = false
  );

CREATE POLICY "etpl_delete" ON public.email_templates FOR DELETE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
    AND is_system = false
  );

-- =============================================================================
-- 11. Storage bucket
-- =============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('email-attachments', 'email-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "email_att_select" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'email-attachments'
    AND (storage.foldername(name))[1]::uuid IN (
      SELECT p.dealership_id::text::uuid FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

CREATE POLICY "email_att_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'email-attachments'
    AND (storage.foldername(name))[1]::uuid IN (
      SELECT p.dealership_id::text::uuid FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- =============================================================================
-- 12. Updated_at triggers
-- =============================================================================
CREATE TRIGGER trg_email_accounts_updated_at
  BEFORE UPDATE ON public.email_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_email_threads_updated_at
  BEFORE UPDATE ON public.email_threads
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_email_templates_updated_at
  BEFORE UPDATE ON public.email_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =============================================================================
-- 13. Predefined templates (system)
-- =============================================================================
INSERT INTO public.email_templates (dealership_id, name, subject, body_html, variables, category, is_system) VALUES
(NULL, 'Bun venit', 'Bine ați venit la {{dealership_name}}!', '<p>Dragă {{client_name}},</p><p>Vă mulțumim că ați ales {{dealership_name}}. Suntem aici pentru a vă ajuta să găsiți mașina perfectă.</p><p>Cu stimă,<br>{{agent_name}}</p>', '{client_name,dealership_name,agent_name}', 'welcome', true),
(NULL, 'Ofertă', 'Ofertă {{car_brand}} {{car_model}} — {{dealership_name}}', '<p>Dragă {{client_name}},</p><p>Conform discuției noastre, vă trimit oferta pentru:</p><p><strong>{{car_brand}} {{car_model}} ({{car_year}})</strong><br>Preț: {{car_price}}</p><p>Oferta este valabilă 7 zile. Nu ezitați să ne contactați pentru detalii.</p><p>Cu stimă,<br>{{agent_name}}<br>{{agent_phone}}</p>', '{client_name,car_brand,car_model,car_year,car_price,dealership_name,agent_name,agent_phone}', 'offer', true),
(NULL, 'Follow-up', 'Cum a fost experiența la {{dealership_name}}?', '<p>Dragă {{client_name}},</p><p>Vă mulțumim pentru vizita recentă la {{dealership_name}}. Sperăm că ați avut o experiență plăcută.</p><p>Dacă aveți întrebări sau doriți să programați un test drive, nu ezitați să ne contactați.</p><p>Cu stimă,<br>{{agent_name}}</p>', '{client_name,dealership_name,agent_name}', 'follow_up', true),
(NULL, 'Confirmare test drive', 'Confirmare test drive — {{car_brand}} {{car_model}}', '<p>Dragă {{client_name}},</p><p>Vă confirmăm programarea test drive-ului pentru:</p><p><strong>{{car_brand}} {{car_model}}</strong></p><p>Vă așteptăm la sediul nostru. Vă rugăm să aveți asupra dumneavoastră permisul de conducere și actul de identitate.</p><p>Cu stimă,<br>{{agent_name}}<br>{{dealership_name}}</p>', '{client_name,car_brand,car_model,agent_name,dealership_name}', 'test_drive', true),
(NULL, 'Livrare', 'Felicitări pentru achiziția {{car_brand}} {{car_model}}!', '<p>Dragă {{client_name}},</p><p>Felicitări! Mașina dumneavoastră <strong>{{car_brand}} {{car_model}}</strong> este pregătită pentru livrare.</p><p>Vă așteptăm pentru ridicare. Documentele necesare: act de identitate, dovada plății integrale.</p><p>Cu stimă,<br>{{agent_name}}<br>{{dealership_name}}</p>', '{client_name,car_brand,car_model,agent_name,dealership_name}', 'delivery', true),
(NULL, 'Service', 'Reamintire programare service — {{dealership_name}}', '<p>Dragă {{client_name}},</p><p>Vă reamintim că aveți o programare la service-ul nostru.</p><p>Dacă doriți să reprogramați, contactați-ne telefonic sau răspundeți la acest email.</p><p>Cu stimă,<br>{{agent_name}}<br>{{dealership_name}}</p>', '{client_name,agent_name,dealership_name}', 'service', true);

-- =============================================================================
-- 14. RPC: check email handle availability
-- =============================================================================
CREATE OR REPLACE FUNCTION public.check_email_handle_available(p_handle TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_blocklist TEXT[] := ARRAY['admin', 'support', 'info', 'noreply', 'postmaster', 'abuse', 'help', 'sales', 'contact', 'test'];
BEGIN
  -- Check blocklist
  IF p_handle = ANY(v_blocklist) THEN
    RETURN false;
  END IF;

  -- Check format: lowercase alphanumeric, 3-30 chars, no dots
  IF p_handle !~ '^[a-z0-9]{3,30}$' THEN
    RETURN false;
  END IF;

  -- Check uniqueness in dealership_settings
  IF EXISTS (SELECT 1 FROM dealership_settings WHERE email_handle = p_handle) THEN
    RETURN false;
  END IF;

  -- Check not used as part of agent handle
  IF EXISTS (SELECT 1 FROM email_accounts WHERE email_handle = p_handle OR email_handle LIKE '%-' || p_handle) THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$;

-- =============================================================================
-- 15. RPC: get email unread count
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_email_unread_count()
RETURNS BIGINT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count BIGINT;
  v_dealership_id UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM profiles WHERE id = auth.uid();

  SELECT COUNT(DISTINCT et.id) INTO v_count
  FROM email_threads et
  LEFT JOIN email_thread_user_state etus ON etus.thread_id = et.id AND etus.user_id = auth.uid()
  WHERE et.dealership_id = v_dealership_id
    AND (etus.is_read IS NULL OR etus.is_read = false)
    AND (etus.is_archived IS NULL OR etus.is_archived = false)
    AND et.account_id IN (
      SELECT id FROM email_accounts
      WHERE dealership_id = v_dealership_id
      AND (user_id = auth.uid() OR is_primary = true)
    );

  RETURN v_count;
END;
$$;
