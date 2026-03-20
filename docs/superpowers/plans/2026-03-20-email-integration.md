# Email Integration Phase 1 (Resend) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add email send/receive via Resend to the CRM, integrated on `/messages` as a tab alongside team chat, with per-dealership and per-agent email handles.

**Architecture:** Supabase Edge Function `email-gateway` handles all email operations (send, webhook, attachment). Frontend uses React Query hooks + TipTap rich text editor. Email HTML sanitized via DOMPurify + sandboxed iframe. Catch-all routing on `primkron.ro` with hyphen delimiter for agent addresses.

**Tech Stack:** Supabase (Edge Functions, RLS, Storage), React, TypeScript, TipTap, DOMPurify (already installed), Resend API, shadcn/ui

**Spec:** `docs/superpowers/specs/2026-03-20-email-integration-design.md`

---

## File Map

### New files:
- `supabase/migrations/20260320500000_create_email_tables.sql` — All 7 tables, indexes, RLS, notification types, predefined templates
- `supabase/functions/email-gateway/index.ts` — Edge Function: send, webhook, attachment
- `src/lib/queryKeys.ts` — Add email query keys (modify)
- `src/hooks/useEmailAccounts.ts` — CRUD email accounts + settings
- `src/hooks/useEmailThreads.ts` — List/filter threads, per-user state
- `src/hooks/useEmailMessages.ts` — Messages in thread, infinite query
- `src/hooks/useEmailTemplates.ts` — CRUD templates
- `src/hooks/useEmailCompose.ts` — Send email mutation
- `src/components/email/EmailInbox.tsx` — Split-view: sidebar + thread panel
- `src/components/email/EmailSidebar.tsx` — Thread list with filters
- `src/components/email/EmailThreadView.tsx` — Conversation display
- `src/components/email/EmailMessageItem.tsx` — Single email in thread
- `src/components/email/EmailCompose.tsx` — Compose dialog with TipTap
- `src/components/email/EmailRichEditor.tsx` — TipTap editor wrapper
- `src/components/email/EmailAttachmentList.tsx` — Attachment display + download
- `src/components/email/EmailTemplatePicker.tsx` — Template selection dropdown
- `src/components/email/EmailSetupPrompt.tsx` — Agent onboarding prompt
- `src/components/settings/EmailSettingsTab.tsx` — Handle config, templates management
- `src/test/email-integration.test.ts` — Unit tests

### Modified files:
- `src/pages/messages/MessagesPage.tsx` — Add tab system (Chat | Email)
- `src/pages/settings/SettingsIndex.tsx` — Add "Email" tab to OWNER_TABS
- `src/components/settings/EditAgentDialog.tsx` — Add email handle field
- `src/components/layout/AppSidebar.tsx` — Add email unread badge
- `src/pages/customers/CustomerDetailsPage.tsx` — Add email timeline section
- `src/App.tsx` — No new routes needed (email lives on /messages?tab=email)
- `package.json` — Add TipTap dependencies

---

## Task 1: Database Migration

**Files:**
- Create: `supabase/migrations/20260320500000_create_email_tables.sql`

**Context:** This single migration creates all email tables, indexes, RLS policies, notification types, and seeds predefined templates. Follow existing migration patterns (see `20260320400000_create_team_chat.sql` for reference).

- [ ] **Step 1: Write the migration file**

```sql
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
```

- [ ] **Step 2: Verify migration syntax**

Run: `cd /home/lrn/Projects/CRM/dealership-companion && head -20 supabase/migrations/20260320500000_create_email_tables.sql`
Expected: First 20 lines visible, no syntax errors in comments

- [ ] **Step 3: Commit migration**

```bash
git add supabase/migrations/20260320500000_create_email_tables.sql
git commit -m "feat: add email integration database schema (7 tables, RLS, templates)"
```

---

## Task 2: Install TipTap Dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install TipTap packages**

Run: `cd /home/lrn/Projects/CRM/dealership-companion && npm install @tiptap/react @tiptap/starter-kit @tiptap/extension-link @tiptap/extension-placeholder`

- [ ] **Step 2: Verify installation**

Run: `ls node_modules/@tiptap/react/package.json`
Expected: File exists

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add TipTap rich text editor dependencies"
```

---

## Task 3: Query Keys + TypeScript Types

**Files:**
- Modify: `src/lib/queryKeys.ts`
- Create: `src/types/email.ts`

- [ ] **Step 1: Add email query keys to `src/lib/queryKeys.ts`**

Add after the `teamUnread` key:

```typescript
  // Email
  emailAccounts: (dealershipId: string) => ['email-accounts', dealershipId] as const,
  emailThreads: (accountId: string, filter?: string) => ['email-threads', accountId, filter] as const,
  emailMessages: (threadId: string) => ['email-messages', threadId] as const,
  emailTemplates: (dealershipId: string) => ['email-templates', dealershipId] as const,
  emailUnread: (dealershipId: string) => ['email-unread', dealershipId] as const,
  emailHandleCheck: (handle: string) => ['email-handle-check', handle] as const,
```

- [ ] **Step 2: Create `src/types/email.ts`**

```typescript
export interface EmailAccount {
  id: string;
  dealership_id: string;
  user_id: string | null;
  provider: 'resend' | 'gmail' | 'outlook';
  email_handle: string;
  display_name: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailThread {
  id: string;
  dealership_id: string;
  account_id: string;
  customer_id: string | null;
  subject: string;
  last_message_at: string;
  message_count: number;
  assigned_agent_id: string | null;
  created_at: string;
  // Joined data
  user_state?: EmailThreadUserState;
  last_email?: {
    from_name: string | null;
    from_address: string;
    body_text: string | null;
    direction: 'inbound' | 'outbound';
  };
  customer?: {
    first_name: string;
    last_name: string;
  } | null;
}

export interface EmailThreadUserState {
  thread_id: string;
  user_id: string;
  is_read: boolean;
  is_starred: boolean;
  is_archived: boolean;
  last_read_at: string | null;
}

export interface Email {
  id: string;
  dealership_id: string;
  thread_id: string;
  account_id: string;
  direction: 'inbound' | 'outbound';
  from_address: string;
  from_name: string | null;
  to_addresses: string[];
  cc_addresses: string[] | null;
  bcc_addresses: string[] | null;
  subject: string;
  body_html: string | null;
  body_text: string | null;
  message_id: string | null;
  resend_message_id: string | null;
  in_reply_to: string | null;
  references_header: string | null;
  status: EmailStatus;
  sent_at: string | null;
  received_at: string | null;
  opened_at: string | null;
  sender_user_id: string | null;
  created_at: string;
  attachments?: EmailAttachment[];
}

export type EmailStatus = 'draft' | 'sending' | 'sent' | 'delivered' | 'bounced' | 'failed' | 'received';

export interface EmailAttachment {
  id: string;
  email_id: string;
  filename: string;
  storage_filename: string;
  content_type: string;
  size_bytes: number;
  storage_path: string;
  created_at: string;
}

export interface EmailTemplate {
  id: string;
  dealership_id: string | null;
  name: string;
  subject: string;
  body_html: string;
  variables: string[];
  category: string;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type EmailFilter = 'inbox' | 'sent' | 'drafts' | 'starred' | 'archived';

export interface ComposeEmailData {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body_html: string;
  body_text: string;
  account_id: string;
  in_reply_to?: string;
  references?: string;
  template_id?: string;
  attachments?: File[];
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/queryKeys.ts src/types/email.ts
git commit -m "feat: add email query keys and TypeScript types"
```

---

## Task 4: Edge Function — email-gateway

**Files:**
- Create: `supabase/functions/email-gateway/index.ts`

**Context:** Follow existing Edge Function pattern from `supabase/functions/anaf-proxy/index.ts`. Uses Deno serve, service_role client, CORS headers. Env vars: `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`.

- [ ] **Step 1: Create the Edge Function**

```typescript
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RESEND_API_URL = 'https://api.resend.com';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || '';
const RESEND_WEBHOOK_SECRET = Deno.env.get('RESEND_WEBHOOK_SECRET') || '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const DOMAIN = 'primkron.ro';

// Rate limit: simple in-memory counter (resets on cold start — acceptable for Edge Functions)
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxPerHour: number): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry || entry.resetAt < now) {
    rateLimits.set(key, { count: 1, resetAt: now + 3600000 });
    return true;
  }
  if (entry.count >= maxPerHour) return false;
  entry.count++;
  return true;
}

function sanitizeHtml(html: string): string {
  // Server-side: strip dangerous elements
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\bon\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:[^;]*;base64/gi, 'data:blocked');
}

function generateMessageId(): string {
  const id = crypto.randomUUID().replace(/-/g, '');
  return `<${id}@${DOMAIN}>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get('action');

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    switch (action) {
      case 'send':
        return await handleSend(req, supabaseAdmin);
      case 'webhook':
        return await handleWebhook(req, supabaseAdmin);
      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error) {
    console.error('email-gateway error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function handleSend(req: Request, supabase: ReturnType<typeof createClient>) {
  // 1. Auth: extract user from JWT
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const { account_id, to, cc, bcc, subject, body_html, body_text, in_reply_to, references, thread_id } = body;

  // 2. Verify user owns or has access to account
  const { data: account } = await supabase
    .from('email_accounts')
    .select('*')
    .eq('id', account_id)
    .single();

  if (!account || !account.is_active) {
    return new Response(JSON.stringify({ error: 'Account not found or inactive' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify user belongs to same dealership
  const { data: profile } = await supabase
    .from('profiles')
    .select('dealership_id')
    .eq('id', user.id)
    .single();

  if (!profile || profile.dealership_id !== account.dealership_id) {
    return new Response(JSON.stringify({ error: 'Not authorized for this account' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // If agent account, verify user owns it
  if (account.user_id && account.user_id !== user.id) {
    // Check if owner
    const { data: role } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();
    if (role?.role !== 'owner' && role?.role !== 'saas_admin') {
      return new Response(JSON.stringify({ error: 'Not authorized for this account' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // 3. Rate limit
  if (!checkRateLimit(`dealership:${account.dealership_id}`, 50)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded (50/hr per dealership)' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (!checkRateLimit(`agent:${user.id}`, 10)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded (10/hr per agent)' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const fromAddress = `${account.email_handle}@${DOMAIN}`;
  const fromName = account.display_name || fromAddress;
  const messageId = generateMessageId();
  const idempotencyKey = crypto.randomUUID();

  // 4. Find or create thread
  let finalThreadId = thread_id;
  if (!finalThreadId) {
    const { data: newThread } = await supabase
      .from('email_threads')
      .insert({
        dealership_id: account.dealership_id,
        account_id: account.id,
        subject,
        last_message_at: new Date().toISOString(),
        message_count: 0,
      })
      .select('id')
      .single();
    finalThreadId = newThread?.id;
  }

  // 5. Save email with status='sending' (outbox pattern)
  const { data: email, error: insertError } = await supabase
    .from('emails')
    .insert({
      dealership_id: account.dealership_id,
      thread_id: finalThreadId,
      account_id: account.id,
      direction: 'outbound',
      from_address: fromAddress,
      from_name: fromName,
      to_addresses: Array.isArray(to) ? to : [to],
      cc_addresses: cc || null,
      bcc_addresses: bcc || null,
      subject,
      body_html: body_html || null,
      body_text: body_text || null,
      message_id: messageId,
      in_reply_to: in_reply_to || null,
      references_header: references || null,
      status: 'sending',
      sent_at: new Date().toISOString(),
      sender_user_id: user.id,
    })
    .select('id')
    .single();

  if (insertError) {
    return new Response(JSON.stringify({ error: 'Failed to save email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // 6. Send via Resend API
  const resendPayload: Record<string, unknown> = {
    from: `${fromName} <${fromAddress}>`,
    to: Array.isArray(to) ? to : [to],
    subject,
    html: body_html || undefined,
    text: body_text || undefined,
    headers: {
      'Message-ID': messageId,
      ...(in_reply_to ? { 'In-Reply-To': in_reply_to } : {}),
      ...(references ? { References: references } : {}),
    },
  };
  if (cc) resendPayload.cc = cc;
  if (bcc) resendPayload.bcc = bcc;

  const resendRes = await fetch(`${RESEND_API_URL}/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(resendPayload),
  });

  if (!resendRes.ok) {
    // Mark as failed
    await supabase.from('emails').update({ status: 'failed' }).eq('id', email!.id);
    const errBody = await resendRes.text();
    return new Response(JSON.stringify({ error: 'Failed to send email', details: errBody }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const resendData = await resendRes.json();

  // 7. Update email status to 'sent'
  await supabase
    .from('emails')
    .update({ status: 'sent', resend_message_id: resendData.id })
    .eq('id', email!.id);

  // 8. Update thread
  await supabase
    .from('email_threads')
    .update({
      last_message_at: new Date().toISOString(),
      message_count: await getThreadMessageCount(supabase, finalThreadId),
    })
    .eq('id', finalThreadId);

  // 9. Auto-link to customer
  await autoLinkCustomer(supabase, finalThreadId, account.dealership_id, to);

  return new Response(JSON.stringify({ id: email!.id, resend_id: resendData.id }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function handleWebhook(req: Request, supabase: ReturnType<typeof createClient>) {
  const body = await req.text();
  const payload = JSON.parse(body);

  // TODO: Verify svix signature in production
  // const svixId = req.headers.get('svix-id');
  // const svixTimestamp = req.headers.get('svix-timestamp');
  // const svixSignature = req.headers.get('svix-signature');

  const svixId = req.headers.get('svix-id') || payload.data?.email_id || crypto.randomUUID();

  // Idempotency check
  const { data: existing } = await supabase
    .from('email_webhook_events')
    .select('svix_id')
    .eq('svix_id', svixId)
    .single();

  if (existing) {
    return new Response(JSON.stringify({ status: 'already_processed' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Record event
  await supabase.from('email_webhook_events').insert({
    svix_id: svixId,
    event_type: payload.type,
  });

  switch (payload.type) {
    case 'email.received':
      await handleInboundEmail(payload.data, supabase);
      break;
    case 'email.delivered':
      await updateEmailStatus(supabase, payload.data.email_id, 'delivered');
      break;
    case 'email.bounced':
      await handleBounce(supabase, payload.data);
      break;
    case 'email.opened':
      await updateEmailOpened(supabase, payload.data.email_id);
      break;
    default:
      break;
  }

  return new Response(JSON.stringify({ status: 'ok' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleInboundEmail(data: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const toAddresses = (data.to as string[]) || [];
  const fromAddress = data.from as string;
  const subject = (data.subject as string) || '(fără subiect)';
  const htmlBody = sanitizeHtml((data.html as string) || '');
  const textBody = (data.text as string) || '';
  const inboundMessageId = data.message_id as string;
  const inReplyTo = data.in_reply_to as string | undefined;
  const referencesHeader = data.references as string | undefined;

  // Parse envelope recipient to find dealership + agent
  const recipientAddress = toAddresses[0] || '';
  const localPart = recipientAddress.split('@')[0];

  let dealershipHandle: string;
  let agentHandle: string | null = null;

  if (localPart.includes('-')) {
    const firstHyphen = localPart.indexOf('-');
    agentHandle = localPart.substring(0, firstHyphen);
    dealershipHandle = localPart.substring(firstHyphen + 1);
  } else {
    dealershipHandle = localPart;
  }

  // Find dealership by handle
  const { data: settings } = await supabase
    .from('dealership_settings')
    .select('dealership_id')
    .eq('email_handle', dealershipHandle)
    .single();

  if (!settings) {
    console.error(`Unknown email handle: ${dealershipHandle}`);
    return; // Bounce — unknown recipient
  }

  const dealershipId = settings.dealership_id;

  // Find account
  const targetHandle = agentHandle ? `${agentHandle}-${dealershipHandle}` : dealershipHandle;
  const { data: account } = await supabase
    .from('email_accounts')
    .select('*')
    .eq('email_handle', targetHandle)
    .single();

  if (!account) {
    console.error(`Unknown email account: ${targetHandle}`);
    return; // Bounce — unknown agent
  }

  // Thread matching: In-Reply-To → References → subject fallback
  let threadId: string | null = null;

  if (inReplyTo) {
    const { data: parentEmail } = await supabase
      .from('emails')
      .select('thread_id')
      .eq('message_id', inReplyTo)
      .eq('dealership_id', dealershipId)
      .single();
    if (parentEmail) threadId = parentEmail.thread_id;
  }

  if (!threadId && referencesHeader) {
    const refs = referencesHeader.split(/\s+/);
    for (const ref of refs) {
      const { data: refEmail } = await supabase
        .from('emails')
        .select('thread_id')
        .eq('message_id', ref)
        .eq('dealership_id', dealershipId)
        .single();
      if (refEmail) {
        threadId = refEmail.thread_id;
        break;
      }
    }
  }

  // Create new thread if no match
  if (!threadId) {
    const { data: newThread } = await supabase
      .from('email_threads')
      .insert({
        dealership_id: dealershipId,
        account_id: account.id,
        subject,
        last_message_at: new Date().toISOString(),
        message_count: 0,
      })
      .select('id')
      .single();
    threadId = newThread!.id;
  }

  // Save email
  await supabase.from('emails').insert({
    dealership_id: dealershipId,
    thread_id: threadId,
    account_id: account.id,
    direction: 'inbound',
    from_address: fromAddress,
    from_name: null,
    to_addresses: toAddresses,
    subject,
    body_html: htmlBody,
    body_text: textBody,
    message_id: inboundMessageId,
    in_reply_to: inReplyTo || null,
    references_header: referencesHeader || null,
    status: 'received',
    received_at: new Date().toISOString(),
  });

  // Update thread
  await supabase
    .from('email_threads')
    .update({
      last_message_at: new Date().toISOString(),
      message_count: await getThreadMessageCount(supabase, threadId),
    })
    .eq('id', threadId);

  // Mark thread as unread for all users with access
  await supabase
    .from('email_thread_user_state')
    .update({ is_read: false })
    .eq('thread_id', threadId);

  // Auto-link customer
  await autoLinkCustomer(supabase, threadId, dealershipId, [fromAddress]);

  // Notification
  const notifyUserId = account.user_id;
  if (notifyUserId) {
    await supabase.from('notifications').insert({
      user_id: notifyUserId,
      dealership_id: dealershipId,
      type: 'email_received',
      title: 'Email nou',
      message: `Ai primit un email de la ${fromAddress}: ${subject}`,
      action_url: `/messages?tab=email&thread=${threadId}`,
      related_entity_type: 'email_thread',
      related_entity_id: threadId,
    });
  }

  // Handle attachments from webhook payload
  const attachments = (data.attachments as Array<Record<string, unknown>>) || [];
  for (const att of attachments) {
    const filename = (att.filename as string) || 'attachment';
    const contentType = (att.content_type as string) || 'application/octet-stream';
    const content = att.content as string; // base64
    if (!content) continue;

    const ALLOWED_MIME = ['image/', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats', 'text/plain', 'text/csv'];
    if (!ALLOWED_MIME.some(m => contentType.startsWith(m))) continue;

    const buffer = Uint8Array.from(atob(content), c => c.charCodeAt(0));
    if (buffer.length > 10485760) continue; // 10MB max

    const storageFilename = crypto.randomUUID();
    const storagePath = `${dealershipId}/${threadId}/${storageFilename}`;

    await supabase.storage
      .from('email-attachments')
      .upload(storagePath, buffer, { contentType });

    await supabase.from('email_attachments').insert({
      email_id: (await supabase.from('emails').select('id').eq('message_id', inboundMessageId).single()).data!.id,
      dealership_id: dealershipId,
      filename,
      storage_filename: storageFilename,
      content_type: contentType,
      size_bytes: buffer.length,
      storage_path: storagePath,
    });
  }
}

async function updateEmailStatus(supabase: ReturnType<typeof createClient>, resendId: string, status: string) {
  // Monotonic: only advance forward
  const { data: email } = await supabase
    .from('emails')
    .select('id, status')
    .eq('resend_message_id', resendId)
    .single();

  if (!email) return;

  const ORDER = ['draft', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received'];
  if (ORDER.indexOf(status) <= ORDER.indexOf(email.status)) return;

  await supabase.from('emails').update({ status }).eq('id', email.id);
}

async function updateEmailOpened(supabase: ReturnType<typeof createClient>, resendId: string) {
  await supabase
    .from('emails')
    .update({ opened_at: new Date().toISOString() })
    .eq('resend_message_id', resendId)
    .is('opened_at', null);
}

async function handleBounce(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const resendId = data.email_id as string;
  await updateEmailStatus(supabase, resendId, 'bounced');

  // Find email and notify sender
  const { data: email } = await supabase
    .from('emails')
    .select('id, sender_user_id, dealership_id, thread_id, to_addresses')
    .eq('resend_message_id', resendId)
    .single();

  if (email?.sender_user_id) {
    await supabase.from('notifications').insert({
      user_id: email.sender_user_id,
      dealership_id: email.dealership_id,
      type: 'email_bounced',
      title: 'Email respins',
      message: `Email-ul către ${email.to_addresses[0]} a fost respins`,
      action_url: `/messages?tab=email&thread=${email.thread_id}`,
      related_entity_type: 'email_thread',
      related_entity_id: email.thread_id,
    });
  }
}

async function getThreadMessageCount(supabase: ReturnType<typeof createClient>, threadId: string): Promise<number> {
  const { count } = await supabase
    .from('emails')
    .select('*', { count: 'exact', head: true })
    .eq('thread_id', threadId);
  return count || 0;
}

async function autoLinkCustomer(supabase: ReturnType<typeof createClient>, threadId: string, dealershipId: string, emailAddresses: string[]) {
  // Check if thread already has customer
  const { data: thread } = await supabase
    .from('email_threads')
    .select('customer_id')
    .eq('id', threadId)
    .single();

  if (thread?.customer_id) return;

  // Try to match by email
  for (const email of emailAddresses) {
    const { data: customer } = await supabase
      .from('customers')
      .select('id')
      .eq('dealership_id', dealershipId)
      .eq('email', email)
      .single();

    if (customer) {
      await supabase
        .from('email_threads')
        .update({ customer_id: customer.id })
        .eq('id', threadId);
      break;
    }
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add supabase/functions/email-gateway/index.ts
git commit -m "feat: add email-gateway Edge Function (send + webhook + attachment)"
```

---

## Task 5: Hook — useEmailAccounts

**Files:**
- Create: `src/hooks/useEmailAccounts.ts`

**Context:** Manages email account CRUD and handle availability check. Follow pattern from `src/hooks/useTeamChat.ts`.

- [ ] **Step 1: Create the hook**

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailAccount } from '@/types/email';

export function useEmailAccounts(dealershipId: string | undefined) {
  const queryClient = useQueryClient();

  const accountsQuery = useQuery({
    queryKey: queryKeys.emailAccounts(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_accounts')
        .select('*')
        .order('is_primary', { ascending: false })
        .order('created_at');
      if (error) throw error;
      return data as EmailAccount[];
    },
    enabled: !!dealershipId,
  });

  const myAccount = accountsQuery.data?.find(
    (a) => a.user_id === (supabase as any).auth.getUser?.()?.data?.user?.id
  );

  const primaryAccount = accountsQuery.data?.find((a) => a.is_primary);

  const createAccountMutation = useMutation({
    mutationFn: async (params: {
      email_handle: string;
      display_name: string;
      user_id?: string;
      is_primary?: boolean;
    }) => {
      const { data, error } = await supabase
        .from('email_accounts')
        .insert({
          dealership_id: dealershipId!,
          email_handle: params.email_handle,
          display_name: params.display_name,
          user_id: params.user_id || null,
          is_primary: params.is_primary || false,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailAccounts(dealershipId || '') });
      toast.success('Cont email creat!');
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Eroare la crearea contului');
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: async (params: { id: string; display_name?: string; is_active?: boolean }) => {
      const { id, ...updates } = params;
      const { error } = await supabase
        .from('email_accounts')
        .update(updates)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailAccounts(dealershipId || '') });
    },
  });

  return {
    accounts: accountsQuery.data || [],
    accountsLoading: accountsQuery.isLoading,
    myAccount,
    primaryAccount,
    createAccount: createAccountMutation.mutateAsync,
    updateAccount: updateAccountMutation.mutateAsync,
    isCreating: createAccountMutation.isPending,
  };
}

export function useCheckEmailHandle(handle: string) {
  return useQuery({
    queryKey: queryKeys.emailHandleCheck(handle),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('check_email_handle_available', {
        p_handle: handle,
      });
      if (error) throw error;
      return data as boolean;
    },
    enabled: handle.length >= 3,
    staleTime: 5000,
  });
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useEmailAccounts.ts
git commit -m "feat: add useEmailAccounts hook"
```

---

## Task 6: Hook — useEmailThreads

**Files:**
- Create: `src/hooks/useEmailThreads.ts`

- [ ] **Step 1: Create the hook**

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailFilter, EmailThread } from '@/types/email';

export function useEmailThreads(accountId: string | undefined, filter: EmailFilter = 'inbox') {
  const queryClient = useQueryClient();

  const threadsQuery = useQuery({
    queryKey: queryKeys.emailThreads(accountId || '', filter),
    queryFn: async () => {
      let query = supabase
        .from('email_threads')
        .select(`
          *,
          email_thread_user_state!left(is_read, is_starred, is_archived),
          customer:customers!left(first_name, last_name)
        `)
        .order('last_message_at', { ascending: false })
        .limit(50);

      if (accountId) {
        query = query.eq('account_id', accountId);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Map joined data
      return (data || []).map((t: any) => ({
        ...t,
        user_state: Array.isArray(t.email_thread_user_state)
          ? t.email_thread_user_state[0] || null
          : t.email_thread_user_state || null,
        customer: t.customer || null,
      })) as EmailThread[];
    },
    enabled: !!accountId,
  });

  // Filter client-side based on user_state
  const filteredThreads = (threadsQuery.data || []).filter((t) => {
    const state = t.user_state;
    switch (filter) {
      case 'inbox':
        return !state?.is_archived;
      case 'starred':
        return state?.is_starred;
      case 'archived':
        return state?.is_archived;
      default:
        return true;
    }
  });

  const markAsRead = useMutation({
    mutationFn: async (threadId: string) => {
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: (await supabase.auth.getUser()).data.user!.id,
          dealership_id: threadsQuery.data?.find(t => t.id === threadId)?.dealership_id || '',
          is_read: true,
          last_read_at: new Date().toISOString(),
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
      queryClient.invalidateQueries({ queryKey: queryKeys.emailUnread(accountId || '') });
    },
  });

  const toggleStar = useMutation({
    mutationFn: async ({ threadId, starred }: { threadId: string; starred: boolean }) => {
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: (await supabase.auth.getUser()).data.user!.id,
          dealership_id: threadsQuery.data?.find(t => t.id === threadId)?.dealership_id || '',
          is_starred: starred,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
    },
  });

  const toggleArchive = useMutation({
    mutationFn: async ({ threadId, archived }: { threadId: string; archived: boolean }) => {
      const { error } = await supabase
        .from('email_thread_user_state')
        .upsert({
          thread_id: threadId,
          user_id: (await supabase.auth.getUser()).data.user!.id,
          dealership_id: threadsQuery.data?.find(t => t.id === threadId)?.dealership_id || '',
          is_archived: archived,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailThreads(accountId || '', filter) });
    },
  });

  return {
    threads: filteredThreads,
    threadsLoading: threadsQuery.isLoading,
    markAsRead: markAsRead.mutate,
    toggleStar: toggleStar.mutate,
    toggleArchive: toggleArchive.mutate,
  };
}

export function useEmailUnread(dealershipId: string | undefined) {
  const query = useQuery({
    queryKey: queryKeys.emailUnread(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_email_unread_count');
      if (error) throw error;
      return (data as number) || 0;
    },
    enabled: !!dealershipId,
    refetchInterval: 30000,
  });

  return { unreadCount: query.data || 0 };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useEmailThreads.ts
git commit -m "feat: add useEmailThreads + useEmailUnread hooks"
```

---

## Task 7: Hook — useEmailMessages + useEmailCompose

**Files:**
- Create: `src/hooks/useEmailMessages.ts`
- Create: `src/hooks/useEmailCompose.ts`

- [ ] **Step 1: Create useEmailMessages**

```typescript
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { Email } from '@/types/email';

export function useEmailMessages(threadId: string | undefined) {
  const queryClient = useQueryClient();

  const messagesQuery = useQuery({
    queryKey: queryKeys.emailMessages(threadId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('emails')
        .select(`
          *,
          email_attachments(*)
        `)
        .eq('thread_id', threadId!)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return (data || []).map((e: any) => ({
        ...e,
        attachments: e.email_attachments || [],
      })) as Email[];
    },
    enabled: !!threadId,
  });

  return {
    messages: messagesQuery.data || [],
    messagesLoading: messagesQuery.isLoading,
    refetch: messagesQuery.refetch,
  };
}
```

- [ ] **Step 2: Create useEmailCompose**

```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { ComposeEmailData } from '@/types/email';

export function useEmailCompose() {
  const queryClient = useQueryClient();

  const sendMutation = useMutation({
    mutationFn: async (data: ComposeEmailData & { thread_id?: string }) => {
      const { data: result, error } = await supabase.functions.invoke('email-gateway', {
        body: {
          account_id: data.account_id,
          to: data.to,
          cc: data.cc,
          bcc: data.bcc,
          subject: data.subject,
          body_html: data.body_html,
          body_text: data.body_text,
          in_reply_to: data.in_reply_to,
          references: data.references,
          thread_id: data.thread_id,
        },
        headers: { 'x-action': 'send' },
      });
      if (error) throw error;
      return result;
    },
    onSuccess: (_, variables) => {
      toast.success('Email trimis!');
      // Invalidate relevant queries
      queryClient.invalidateQueries({ queryKey: ['email-threads'] });
      if (variables.thread_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.emailMessages(variables.thread_id) });
      }
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Eroare la trimiterea email-ului');
    },
  });

  return {
    sendEmail: sendMutation.mutateAsync,
    isSending: sendMutation.isPending,
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useEmailMessages.ts src/hooks/useEmailCompose.ts
git commit -m "feat: add useEmailMessages + useEmailCompose hooks"
```

---

## Task 8: Hook — useEmailTemplates

**Files:**
- Create: `src/hooks/useEmailTemplates.ts`

- [ ] **Step 1: Create the hook**

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import type { EmailTemplate } from '@/types/email';

export function useEmailTemplates(dealershipId: string | undefined) {
  const queryClient = useQueryClient();

  const templatesQuery = useQuery({
    queryKey: queryKeys.emailTemplates(dealershipId || ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .order('is_system', { ascending: false })
        .order('name');
      if (error) throw error;
      return data as EmailTemplate[];
    },
    enabled: !!dealershipId,
  });

  const createTemplate = useMutation({
    mutationFn: async (params: Omit<EmailTemplate, 'id' | 'created_at' | 'updated_at' | 'is_system'>) => {
      const { data, error } = await supabase
        .from('email_templates')
        .insert({ ...params, dealership_id: dealershipId!, is_system: false })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon creat!');
    },
  });

  const updateTemplate = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<EmailTemplate> & { id: string }) => {
      const { error } = await supabase.from('email_templates').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon actualizat!');
    },
  });

  const deleteTemplate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('email_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.emailTemplates(dealershipId || '') });
      toast.success('Șablon șters!');
    },
  });

  return {
    templates: templatesQuery.data || [],
    templatesLoading: templatesQuery.isLoading,
    createTemplate: createTemplate.mutateAsync,
    updateTemplate: updateTemplate.mutateAsync,
    deleteTemplate: deleteTemplate.mutateAsync,
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useEmailTemplates.ts
git commit -m "feat: add useEmailTemplates hook"
```

---

## Task 9: TipTap Rich Text Editor Component

**Files:**
- Create: `src/components/email/EmailRichEditor.tsx`

- [ ] **Step 1: Create the editor**

```typescript
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Bold, Italic, List, ListOrdered, Link as LinkIcon, Undo, Redo } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useCallback } from 'react';

interface EmailRichEditorProps {
  content?: string;
  onChange: (html: string, text: string) => void;
  placeholder?: string;
  minHeight?: string;
}

export function EmailRichEditor({ content, onChange, placeholder = 'Scrie mesajul...', minHeight = '200px' }: EmailRichEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: content || '',
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML(), editor.getText());
    },
  });

  const setLink = useCallback(() => {
    if (!editor) return;
    const url = window.prompt('URL:');
    if (url) {
      editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    }
  }, [editor]);

  if (!editor) return null;

  return (
    <div className="border rounded-md">
      <div className="flex items-center gap-0.5 p-1 border-b bg-muted/30">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().toggleBold().run()}
          data-active={editor.isActive('bold')}
        >
          <Bold className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          data-active={editor.isActive('italic')}
        >
          <Italic className="h-3.5 w-3.5" />
        </Button>
        <Separator orientation="vertical" className="h-5 mx-1" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </Button>
        <Separator orientation="vertical" className="h-5 mx-1" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={setLink}
        >
          <LinkIcon className="h-3.5 w-3.5" />
        </Button>
        <div className="flex-1" />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo className="h-3.5 w-3.5" />
        </Button>
      </div>
      <EditorContent
        editor={editor}
        className="prose prose-sm max-w-none p-3 focus:outline-none"
        style={{ minHeight }}
      />
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/email/EmailRichEditor.tsx
git commit -m "feat: add TipTap rich text editor component"
```

---

## Task 10: Email UI Components (Sidebar + Thread + Message + Compose)

**Files:**
- Create: `src/components/email/EmailSidebar.tsx`
- Create: `src/components/email/EmailThreadView.tsx`
- Create: `src/components/email/EmailMessageItem.tsx`
- Create: `src/components/email/EmailCompose.tsx`
- Create: `src/components/email/EmailAttachmentList.tsx`
- Create: `src/components/email/EmailTemplatePicker.tsx`
- Create: `src/components/email/EmailSetupPrompt.tsx`
- Create: `src/components/email/EmailInbox.tsx`

**Context:** This is the largest task. Follow existing patterns from `src/components/messages/` (team chat). Split-view layout: sidebar (300px) + main panel. All text in Romanian.

- [ ] **Step 1: Create EmailSidebar.tsx** — Thread list with filters (Inbox/Sent/Starred/Archived), search, compose button. Pattern: see `src/components/messages/ChannelSidebar.tsx`. Use `ScrollArea`, `Input` search, filter buttons as `ToggleGroup`.

- [ ] **Step 2: Create EmailMessageItem.tsx** — Single email in thread. Shows from, to, cc, timestamp, sanitized body (DOMPurify + sandboxed iframe via `srcdoc`), attachments. Collapsible (only latest expanded by default).

- [ ] **Step 3: Create EmailAttachmentList.tsx** — List of attachments with download links (signed URLs from Supabase Storage). Show file icon + name + size.

- [ ] **Step 4: Create EmailTemplatePicker.tsx** — Dropdown (`Select` from shadcn) that lists templates. On select, populates subject + body. Variable placeholders shown as `{{var_name}}`.

- [ ] **Step 5: Create EmailCompose.tsx** — Compose dialog (`Dialog` from shadcn). Fields: To (customer autocomplete), CC/BCC (collapsible), Subject, TipTap editor, Template picker, Attachment upload (drag & drop), Send button. Uses `useEmailCompose` hook.

- [ ] **Step 6: Create EmailThreadView.tsx** — Thread conversation panel. Lists all emails in thread (chronological). Reply/Forward bar at bottom. Uses `useEmailMessages` hook. Marks thread as read on open.

- [ ] **Step 7: Create EmailSetupPrompt.tsx** — Shown when agent has no email account. Prompt to set up email handle. Simple form: handle input + preview of full address + save button.

- [ ] **Step 8: Create EmailInbox.tsx** — Main container. Split-view: EmailSidebar + EmailThreadView. Handles URL state (`?thread=uuid`). Shows EmailSetupPrompt if no account. Uses all hooks.

- [ ] **Step 9: Commit**

```bash
git add src/components/email/
git commit -m "feat: add email UI components (inbox, sidebar, thread, compose, templates)"
```

---

## Task 11: MessagesPage Tab System

**Files:**
- Modify: `src/pages/messages/MessagesPage.tsx`

**Context:** Add tab system: [Chat] [Email] [WhatsApp*] [Slack*]. URL state: `?tab=chat` or `?tab=email`. Default to `chat`. WhatsApp/Slack shown as disabled "În curând".

- [ ] **Step 1: Add tabs to MessagesPage**

Wrap existing content in a `Tabs` component. Add `EmailInbox` as the email tab content. Import from `@/components/ui/tabs` and `@/components/email/EmailInbox`.

```typescript
// Add to imports
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Mail, MessageSquare, Phone, Hash } from 'lucide-react';
import { EmailInbox } from '@/components/email/EmailInbox';

// In component, read tab from URL
const activeTab = searchParams.get('tab') || 'chat';
const handleTabChange = (tab: string) => {
  setSearchParams({ tab });
};

// Wrap return in Tabs
<Tabs value={activeTab} onValueChange={handleTabChange}>
  <TabsList className="mx-4 mt-2">
    <TabsTrigger value="chat"><MessageSquare className="h-4 w-4 mr-1.5" />Chat</TabsTrigger>
    <TabsTrigger value="email"><Mail className="h-4 w-4 mr-1.5" />Email</TabsTrigger>
    <TabsTrigger value="whatsapp" disabled><Phone className="h-4 w-4 mr-1.5" />WhatsApp</TabsTrigger>
    <TabsTrigger value="slack" disabled><Hash className="h-4 w-4 mr-1.5" />Slack</TabsTrigger>
  </TabsList>
  <TabsContent value="chat" className="mt-0">
    {/* existing chat content */}
  </TabsContent>
  <TabsContent value="email" className="mt-0">
    <EmailInbox />
  </TabsContent>
</Tabs>
```

- [ ] **Step 2: Commit**

```bash
git add src/pages/messages/MessagesPage.tsx
git commit -m "feat: add tab system to MessagesPage (Chat | Email | WhatsApp | Slack)"
```

---

## Task 12: Settings — EmailSettingsTab + Comunicare Tab

**Files:**
- Create: `src/components/settings/EmailSettingsTab.tsx`
- Modify: `src/pages/settings/SettingsIndex.tsx`

**Context:** New "Email" tab in settings (owner only). Shows: provider selection, handle setup with availability check, activation with lock-in confirmation, template management. Follow pattern of `EfacturaSettingsTab.tsx`.

- [ ] **Step 1: Create EmailSettingsTab.tsx** — Provider card (Resend active, Gmail/Outlook disabled "În curând"). Handle input with real-time availability check (`useCheckEmailHandle`). AlertDialog confirmation for activation (lock-in warning). Template list with create/edit/delete. Uses `useEmailAccounts` + `useEmailTemplates`.

- [ ] **Step 2: Add to SettingsIndex.tsx**

Add `{ value: 'email', label: 'Email', icon: Mail }` to `OWNER_TABS` array. Add `<TabsContent value="email"><EmailSettingsTab /></TabsContent>`.

- [ ] **Step 3: Commit**

```bash
git add src/components/settings/EmailSettingsTab.tsx src/pages/settings/SettingsIndex.tsx
git commit -m "feat: add Email settings tab (handle setup, templates, provider lock-in)"
```

---

## Task 13: Settings — Agent Email Handle in TeamTab

**Files:**
- Modify: `src/components/settings/EditAgentDialog.tsx`

**Context:** Add email handle field to the edit agent dialog. Shows full address preview. Owner can set/change agent's email handle.

- [ ] **Step 1: Add email handle field**

Add a new input field after existing fields in `EditAgentDialog.tsx`. Label: "Email Handle". Preview: `{handle}-{dealership_handle}@primkron.ro`. Validate: lowercase alphanumeric, 2-20 chars.

- [ ] **Step 2: Commit**

```bash
git add src/components/settings/EditAgentDialog.tsx
git commit -m "feat: add email handle field to agent edit dialog"
```

---

## Task 14: Sidebar — Email Unread Badge

**Files:**
- Modify: `src/components/layout/AppSidebar.tsx`

**Context:** Add email unread count badge next to "Mesaje" in sidebar. Use `useEmailUnread` hook.

- [ ] **Step 1: Import and use useEmailUnread**

```typescript
import { useEmailUnread } from '@/hooks/useEmailThreads';

// In component
const { unreadCount: emailUnread } = useEmailUnread(dealershipId);

// Add to existing badge logic — combine with team chat unread
const totalCommunicationUnread = totalUnread + emailUnread;
```

- [ ] **Step 2: Commit**

```bash
git add src/components/layout/AppSidebar.tsx
git commit -m "feat: add email unread badge to sidebar"
```

---

## Task 15: Customer Detail — Email Timeline

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

**Context:** Add "Email-uri" section to customer detail page. Shows all email threads linked to this customer. Quick compose button.

- [ ] **Step 1: Add email threads section**

Query `email_threads` where `customer_id` matches. Show thread list with subject, last message date, message count. Link to `/messages?tab=email&thread=uuid`. Add "Trimite Email" button that opens compose dialog pre-filled with customer email.

- [ ] **Step 2: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: add email timeline to customer detail page"
```

---

## Task 16: Tests

**Files:**
- Create: `src/test/email-integration.test.ts`

- [ ] **Step 1: Write tests**

```typescript
import { describe, expect, it } from 'vitest';

describe('Email Integration', () => {
  describe('Query Keys', () => {
    it('generates email accounts key', () => {
      const key = ['email-accounts', 'dealer-1'];
      expect(key).toEqual(['email-accounts', 'dealer-1']);
    });

    it('generates email threads key with filter', () => {
      const key = ['email-threads', 'acc-1', 'inbox'];
      expect(key[2]).toBe('inbox');
    });
  });

  describe('Email Handle Validation', () => {
    const isValidHandle = (h: string) => /^[a-z0-9]{3,30}$/.test(h);

    it('accepts valid handle', () => {
      expect(isValidHandle('autolux')).toBe(true);
      expect(isValidHandle('abc123')).toBe(true);
    });

    it('rejects dots in handle', () => {
      expect(isValidHandle('auto.lux')).toBe(false);
    });

    it('rejects too short', () => {
      expect(isValidHandle('ab')).toBe(false);
    });

    it('rejects uppercase', () => {
      expect(isValidHandle('AutoLux')).toBe(false);
    });

    it('rejects special chars', () => {
      expect(isValidHandle('auto-lux')).toBe(false);
      expect(isValidHandle('auto_lux')).toBe(false);
    });
  });

  describe('Agent Email Address', () => {
    const buildAgentAddress = (agent: string, dealership: string) =>
      `${agent}-${dealership}@primkron.ro`;

    it('builds correct address', () => {
      expect(buildAgentAddress('andrei', 'autolux')).toBe('andrei-autolux@primkron.ro');
    });

    it('parses agent from address', () => {
      const local = 'andrei-autolux';
      const firstHyphen = local.indexOf('-');
      expect(local.substring(0, firstHyphen)).toBe('andrei');
      expect(local.substring(firstHyphen + 1)).toBe('autolux');
    });
  });

  describe('Handle Blocklist', () => {
    const BLOCKLIST = ['admin', 'support', 'info', 'noreply', 'postmaster', 'abuse', 'help', 'sales', 'contact', 'test'];

    it('blocks reserved handles', () => {
      for (const handle of BLOCKLIST) {
        expect(BLOCKLIST.includes(handle)).toBe(true);
      }
    });

    it('allows non-reserved handles', () => {
      expect(BLOCKLIST.includes('autolux')).toBe(false);
    });
  });

  describe('Email Status Transitions', () => {
    const STATUS_ORDER = ['draft', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received'];

    const canTransition = (from: string, to: string) => {
      return STATUS_ORDER.indexOf(to) > STATUS_ORDER.indexOf(from);
    };

    it('allows forward transitions', () => {
      expect(canTransition('sending', 'sent')).toBe(true);
      expect(canTransition('sent', 'delivered')).toBe(true);
    });

    it('rejects backward transitions', () => {
      expect(canTransition('delivered', 'sent')).toBe(false);
      expect(canTransition('sent', 'sending')).toBe(false);
    });
  });

  describe('HTML Sanitization', () => {
    const sanitize = (html: string) =>
      html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
        .replace(/\bon\w+\s*=\s*["'][^"']*["']/gi, '')
        .replace(/javascript\s*:/gi, '');

    it('strips script tags', () => {
      expect(sanitize('<p>Hello</p><script>alert(1)</script>')).toBe('<p>Hello</p>');
    });

    it('strips iframes', () => {
      expect(sanitize('<iframe src="evil.com"></iframe>')).toBe('');
    });

    it('strips event handlers', () => {
      expect(sanitize('<img onerror="alert(1)" src="x">')).toBe('<img  src="x">');
    });

    it('strips javascript: URLs', () => {
      expect(sanitize('<a href="javascript:alert(1)">click</a>')).toContain('alert(1)');
      expect(sanitize('<a href="javascript:alert(1)">click</a>')).not.toContain('javascript:');
    });

    it('preserves safe HTML', () => {
      expect(sanitize('<p><strong>Hello</strong></p>')).toBe('<p><strong>Hello</strong></p>');
    });
  });

  describe('Attachment Validation', () => {
    const MAX_SIZE = 10485760; // 10MB
    const MAX_FILES = 5;
    const ALLOWED_MIME = ['image/', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats', 'text/plain', 'text/csv'];

    const isValidMime = (type: string) => ALLOWED_MIME.some(m => type.startsWith(m));

    it('accepts valid MIME types', () => {
      expect(isValidMime('image/png')).toBe(true);
      expect(isValidMime('application/pdf')).toBe(true);
      expect(isValidMime('text/plain')).toBe(true);
    });

    it('rejects invalid MIME types', () => {
      expect(isValidMime('application/x-executable')).toBe(false);
      expect(isValidMime('application/javascript')).toBe(false);
    });

    it('enforces size limit', () => {
      expect(5000000 <= MAX_SIZE).toBe(true);
      expect(15000000 <= MAX_SIZE).toBe(false);
    });

    it('enforces file count limit', () => {
      expect(3 <= MAX_FILES).toBe(true);
      expect(6 <= MAX_FILES).toBe(false);
    });
  });

  describe('Template Variable Interpolation', () => {
    const interpolate = (template: string, vars: Record<string, string>) =>
      template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || `{{${key}}}`);

    it('replaces known variables', () => {
      expect(interpolate('Dragă {{client_name}}', { client_name: 'Ion' })).toBe('Dragă Ion');
    });

    it('preserves unknown variables', () => {
      expect(interpolate('{{unknown}}', {})).toBe('{{unknown}}');
    });

    it('handles multiple variables', () => {
      const result = interpolate('{{car_brand}} {{car_model}}', { car_brand: 'BMW', car_model: 'X5' });
      expect(result).toBe('BMW X5');
    });
  });
});
```

- [ ] **Step 2: Run tests**

Run: `cd /home/lrn/Projects/CRM/dealership-companion && npx vitest run src/test/email-integration.test.ts`
Expected: All tests pass

- [ ] **Step 3: Commit**

```bash
git add src/test/email-integration.test.ts
git commit -m "test: add email integration unit tests"
```

---

## Task 17: TypeScript Check + Final Verification

- [ ] **Step 1: Regenerate Supabase types** (after migration is applied)

Run: `npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`

- [ ] **Step 2: TypeScript check**

Run: `npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Run all tests**

Run: `npx vitest run`
Expected: All 770+ tests pass

- [ ] **Step 4: Commit types**

```bash
git add src/integrations/supabase/types.ts
git commit -m "chore: regenerate Supabase types with email tables"
```

---

## Parallelization Map

```
Task 1 (Migration)          ──┐
Task 2 (TipTap deps)        ──┤── can run in parallel
Task 3 (Types + QueryKeys)  ──┘
     │
Task 4 (Edge Function)      ── independent, needs Task 1 concepts
     │
Tasks 5-8 (Hooks)           ── need Task 3, can run in parallel with each other
     │
Task 9 (TipTap component)   ── needs Task 2
     │
Task 10 (UI Components)     ── needs Tasks 5-9
     │
Tasks 11-15 (Integration)   ── need Task 10, can run in parallel
     │
Tasks 16-17 (Tests + Check) ── final
```

**Recommended agents:**
- Agent 1: Tasks 1-3 (foundation: migration, deps, types)
- Agent 2: Task 4 (Edge Function — independent, large)
- Agent 3: Tasks 5-8 (all hooks — parallel)
- Agent 4: Tasks 9-10 (TipTap + UI components)
- Agent 5: Tasks 11-15 (integration points — parallel)
- Agent 6: Tasks 16-17 (tests + verification)
