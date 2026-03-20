# Email Integration — Phase 1 (Resend) v2

> **v2**: All issues from quad review (Gemini + DeepSeek + Codex + Perplexity) fixed.

## Overview

Add email capabilities to the CRM via Resend, integrated on `/messages` as a tab alongside team chat. Each dealership gets a handle (`autolux@primkron.ro`) and each agent gets a personal address (`andrei-autolux@primkron.ro`). Full send/receive/reply/forward with attachments, rich text editor, and templates.

## Architecture

### Provider Lock-In
- Dealership chooses ONE email provider: Resend (Phase 1), Gmail, or Outlook (Phase 2+)
- Once activated, provider **cannot be changed** (only SaaS admin can reset)
- Confirmation dialog before activation: "Atenție: odată activat, provider-ul de email nu poate fi schimbat."
- Phase 1: only Resend available; Gmail/Outlook shown as "În curând" (disabled)

### Email Addresses

**Per dealership:**
- Owner configures handle in **Setări → Comunicare** (new settings tab)
- Handle validation: lowercase, alphanumeric only (NO dots), 3-30 chars, unique across all dealerships
- Blocklist: `admin, support, info, noreply, postmaster, abuse, help, sales, contact, test`
- Result: `{handle}@primkron.ro` — owner/manager inbox

**Per agent:**
- Owner sets agent email handle from **Setări → Echipă** (edit agent dialog)
- OR agent chooses on first access to email tab (onboarding prompt)
- Format: `{agent_handle}-{dealership_handle}@primkron.ro` (hyphen delimiter, NOT dot — avoids routing ambiguity)
- Example: `andrei-autolux@primkron.ro`
- Validation: lowercase, alphanumeric, 2-20 chars, unique within dealership

### Edge Function: `email-gateway`

Single Supabase Edge Function handling all email operations.

**Authentication:**
- `send` action: Extract user `uid` from Supabase Auth JWT (`Authorization: Bearer <token>`). Verify user owns or has permission on `account_id` before sending. Reject with 403 if unauthorized.
- `webhook` action: Verify Resend webhook signature via `svix` library using `RESEND_WEBHOOK_SECRET` env var. Reject with 401 if invalid. Log rejected attempts.
- `attachment` action: JWT auth same as `send`.

**Endpoints (via `action` param):**
1. `send` — Send email via Resend API (JWT auth required)
2. `webhook` — Receive Resend webhook events (svix signature verification)
3. `attachment` — Download attachment from Supabase Storage (JWT auth required)

**Outbound flow (outbox pattern):**
```
Agent composes → HTTP call (supabase.functions.invoke) → Edge Function
  → 1. Save email to DB with status='sending' (outbox record FIRST)
  → 2. Send via Resend API with Idempotency-Key header
  → 3. Update status to 'sent' + store resend_message_id + message_id
  → 4. Update thread (or create new)
  → 5. Auto-link to customer (match by email)
  → 6. Return email ID
  (If Resend fails → status='failed', agent sees error)
  (If DB write after send fails → webhook reconciles status)
```

**Inbound flow:**
```
Client replies → primkron.ro MX → Resend → webhook POST → Edge Function
  → 0. Verify svix signature
  → 1. Check svix-id for idempotency (skip if already processed)
  → 2. Parse envelope recipient (rcpt_to), NOT To header
  → 3. Extract dealership + agent from address (split on hyphen)
  → 4. Validate SPF/DKIM/DMARC results from payload
  → 5. Find/create thread (match by In-Reply-To/References using message_id, subject as last resort + advisory lock)
  → 6. Parse body + attachments from webhook payload (no extra API call needed)
  → 7. Sanitize HTML (strip scripts, event handlers, unsafe URLs)
  → 8. Validate + save attachments to storage (UUID filename, MIME check, 10MB max)
  → 9. Save email to DB
  → 10. Create notification for agent
  → 11. Auto-link to customer (match sender email)
```

### Catch-All Routing

Resend catch-all on `primkron.ro` domain captures all incoming emails. Edge Function parses the **envelope recipient** (`rcpt_to`):
- `autolux@primkron.ro` → dealership owner inbox
- `andrei-autolux@primkron.ro` → agent Andrei's inbox (split on first hyphen: agent=`andrei`, dealership=`autolux`)
- Unknown prefix → **bounce** (NOT silently route to general inbox — prevents privacy leaks from typos)
- No dealership match → discard

### Rate Limiting

**Outbound (send endpoint):**
- Max 50 emails/hour per dealership
- Max 10 emails/hour per agent
- Enforced in Edge Function via rate limit counter in DB/KV
- Resend Batch API for bulk operations (future)

**Inbound (webhook):**
- Max 200 webhooks/minute total (Resend retry handles overflow)
- svix-id deduplication prevents double-processing

**Resend API limits:**
- 5 req/sec per team (shared across all dealerships)
- Application-level queue if needed (future, for scale)

## Database Schema

### Table: `email_accounts`
```sql
CREATE TABLE public.email_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,  -- NULL = dealership-level account
  provider TEXT NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'gmail', 'outlook')),
  email_handle TEXT NOT NULL,           -- 'autolux' or 'andrei-autolux'
  display_name TEXT,                    -- 'Ion Popescu' or 'AutoLux SRL'
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_primary BOOLEAN NOT NULL DEFAULT false,  -- true for dealership-level account
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email_handle)                  -- globally unique handles
);
```

### Table: `email_threads`
```sql
CREATE TABLE public.email_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  subject TEXT NOT NULL,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  message_count INT NOT NULL DEFAULT 0,
  assigned_agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Tenant isolation: composite FK ensures account belongs to same dealership
  FOREIGN KEY (account_id, dealership_id) REFERENCES email_accounts(id, dealership_id)
);
-- Note: email_accounts needs UNIQUE(id, dealership_id) for composite FK
ALTER TABLE email_accounts ADD CONSTRAINT uq_email_accounts_id_dealership UNIQUE(id, dealership_id);
```

### Table: `email_thread_user_state` (per-user read/star/archive)
```sql
CREATE TABLE public.email_thread_user_state (
  thread_id UUID NOT NULL REFERENCES email_threads(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  is_starred BOOLEAN NOT NULL DEFAULT false,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (thread_id, user_id)
);
```

### Table: `emails`
```sql
CREATE TABLE public.emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  thread_id UUID NOT NULL REFERENCES email_threads(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  from_address TEXT NOT NULL,
  from_name TEXT,
  to_addresses TEXT[] NOT NULL,
  cc_addresses TEXT[],
  bcc_addresses TEXT[],
  subject TEXT NOT NULL,
  body_html TEXT,                       -- sanitized via DOMPurify/server-side before storage
  body_text TEXT,
  message_id TEXT UNIQUE,               -- RFC 2822 Message-ID header (globally unique)
  resend_message_id TEXT,               -- Resend's internal ID
  in_reply_to TEXT,                     -- RFC 2822 In-Reply-To header
  references_header TEXT,               -- RFC 2822 References header (space-separated)
  status TEXT NOT NULL DEFAULT 'sending' CHECK (status IN ('draft', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received')),
  sent_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  sender_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,  -- agent who sent (outbound)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Tenant isolation
  FOREIGN KEY (thread_id, dealership_id) REFERENCES email_threads(id, dealership_id)
);
ALTER TABLE email_threads ADD CONSTRAINT uq_email_threads_id_dealership UNIQUE(id, dealership_id);
```

### Table: `email_attachments`
```sql
CREATE TABLE public.email_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id UUID NOT NULL REFERENCES emails(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,               -- original filename (display only)
  storage_filename TEXT NOT NULL,       -- UUID-based filename (prevents path traversal)
  content_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),  -- max 10MB
  storage_path TEXT NOT NULL,           -- path in Supabase storage bucket
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Table: `email_templates`
```sql
CREATE TABLE public.email_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID REFERENCES dealerships(id) ON DELETE CASCADE,  -- NULL = system template
  name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  variables TEXT[] NOT NULL DEFAULT '{}',  -- ['client_name', 'car_brand', 'car_model']
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'offer', 'follow_up', 'welcome', 'test_drive', 'delivery', 'service')),
  is_system BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### Table: `email_webhook_events` (idempotency)
```sql
CREATE TABLE public.email_webhook_events (
  svix_id TEXT PRIMARY KEY,             -- from svix-id header
  event_type TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Auto-cleanup old events (older than 7 days)
-- pg_cron job: DELETE FROM email_webhook_events WHERE processed_at < now() - interval '7 days'
```

### `dealership_settings` additions
```sql
ALTER TABLE dealership_settings
  ADD COLUMN email_provider TEXT CHECK (email_provider IN ('resend', 'gmail', 'outlook')),
  ADD COLUMN email_handle TEXT,                -- dealership handle (e.g., 'autolux')
  ADD COLUMN email_provider_locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN email_activated_at TIMESTAMPTZ;
```

### Indexes
```sql
CREATE INDEX idx_email_threads_account ON email_threads(account_id, last_message_at DESC);
CREATE INDEX idx_email_threads_customer ON email_threads(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX idx_email_threads_assigned ON email_threads(assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;
CREATE INDEX idx_email_threads_dealership ON email_threads(dealership_id);
CREATE INDEX idx_emails_thread ON emails(thread_id, created_at);
CREATE INDEX idx_emails_message_id ON emails(message_id) WHERE message_id IS NOT NULL;
CREATE INDEX idx_emails_resend_id ON emails(resend_message_id) WHERE resend_message_id IS NOT NULL;
CREATE INDEX idx_emails_dealership ON emails(dealership_id);
CREATE INDEX idx_email_accounts_dealership ON email_accounts(dealership_id);
CREATE INDEX idx_email_accounts_user ON email_accounts(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_email_attachments_email ON email_attachments(email_id);
CREATE INDEX idx_email_thread_user_state ON email_thread_user_state(user_id, is_archived);
```

### RLS Policies

**email_accounts:** SELECT all in dealership. INSERT/UPDATE only owner.
**email_threads:** SELECT based on account ownership (agent sees own + dealership-level). Owner sees all.
**email_thread_user_state:** SELECT/UPDATE own rows only (`user_id = auth.uid()` AND dealership match).
**emails:** SELECT based on thread access.
**email_attachments:** SELECT based on email access.
**email_templates:** SELECT `dealership_id = get_user_dealership_id(auth.uid()) OR dealership_id IS NULL`. INSERT/UPDATE/DELETE only owner (for dealership templates, not system).

### Storage

Bucket: `email-attachments` (private)
Path: `{dealership_id}/{thread_id}/{email_id}/{uuid_filename}` (UUID-based filename, original name in DB)
Max: 10MB per file, 5 files per email
MIME validation: allowlist (`image/*`, `application/pdf`, `application/msword`, `application/vnd.openxmlformats*`, `text/plain`, `text/csv`)
Signed URLs for download (membership check via RPC).

### Security: HTML Sanitization

Inbound email HTML is attacker-controlled. Before saving `body_html`:
1. **Server-side (Edge Function):** Strip `<script>`, `<iframe>`, `<object>`, `<embed>`, event handlers (`on*`), `javascript:` URLs, `data:` URIs (except images)
2. **Client-side (rendering):** Use `DOMPurify` before rendering + render in sandboxed `<iframe>` with `sandbox` attribute (no scripts, no forms)

### Security: Inbound Validation

For inbound emails, check SPF/DKIM/DMARC authentication results from Resend payload:
- If all fail → mark email as suspicious, show warning badge in UI
- Don't reject outright (legitimate emails sometimes fail DMARC)

### Thread Matching (safe threading)

1. **Primary:** Match `In-Reply-To` header against stored `message_id` in `emails` table
2. **Secondary:** Match `References` header entries against stored `message_id` values
3. **Last resort only:** Subject match + same participants (both conditions required)
4. **Race condition prevention:** Use `INSERT ... ON CONFLICT` or `pg_advisory_xact_lock(hashtext(thread_key))` when creating threads

### Status Transitions (monotonic)

```
draft → sending → sent → delivered
                     ↘ failed
                        delivered → bounced
                                  → opened
received (inbound only)
```
Edge Function enforces: status can only advance forward (no regression).

## Frontend

### /messages Page — Tab System

```
┌─────────────────────────────────────────────────────┐
│  [💬 Chat]  [📧 Email]  [📱 WhatsApp*]  [💼 Slack*] │
├─────────────────────────────────────────────────────┤
│                                                     │
│   (tab content — existing chat OR new email inbox)  │
│                                                     │
└─────────────────────────────────────────────────────┘
* = "În curând" / disabled
```

URL state: `/messages?tab=email&thread=uuid`

### Email Tab Layout (split-view, same as chat)

**Sidebar (300px):**
- Search bar
- Compose button (primary)
- Filter: Inbox | Sent | Drafts | Starred | Archived
- Thread list: sender/recipient, subject preview, timestamp, unread dot

**Main panel:**
- Thread view: list of emails in conversation (newest at bottom)
- Each email: from, to, cc, timestamp, sanitized body (DOMPurify + sandboxed iframe), attachments
- Reply/Forward bar at bottom
- Rich text editor (TipTap) for compose/reply

### Email Compose Dialog

- To field with customer autocomplete
- CC/BCC (collapsible)
- Subject
- TipTap rich text editor (bold, italic, lists, links)
- Template picker dropdown
- Attachment upload (drag & drop, max 5 files, 10MB each)
- Send button + schedule for later (future)

### Settings → Comunicare (new tab, owner only)

- Email provider selection (Resend active, Gmail/Outlook disabled with "În curând")
- Handle input + availability check + confirmation dialog (provider lock-in)
- Status: active/inactive
- Default signature editor
- Template management (list, create, edit, delete)

### Settings → Echipă (existing, enhanced)

- New field: Email handle per agent
- Shows full address: `andrei-autolux@primkron.ro`

### Customer Detail Page — Email Timeline

- New section/tab: "Email-uri"
- Shows all email threads with this customer
- Quick compose from customer page

## Notifications

New notification types: `email_received`, `email_bounced`

- `email_received`: "Ai primit un email de la {sender}" → link to thread
- `email_bounced`: "Email-ul către {recipient} a fost respins" → link to thread

## Predefined Templates

1. **Bun venit** — Welcome email for new customer
2. **Ofertă** — Car offer with details
3. **Follow-up** — After test drive / visit
4. **Confirmare test drive** — Test drive appointment confirmation
5. **Livrare** — Delivery notification
6. **Service** — Service appointment reminder

Variables: `{{client_name}}`, `{{client_first_name}}`, `{{car_brand}}`, `{{car_model}}`, `{{car_year}}`, `{{car_price}}`, `{{dealership_name}}`, `{{agent_name}}`, `{{agent_phone}}`

## Dependencies

- `@tiptap/react` + `@tiptap/starter-kit` + `@tiptap/extension-link` (rich text editor)
- `dompurify` (HTML sanitization on client-side rendering)
- Resend domain verification for `primkron.ro` (MX record for inbound)
- `RESEND_API_KEY` + `RESEND_WEBHOOK_SECRET` as Edge Function env vars

## Review Fixes Applied (v2)

| # | Issue | Source | Fix |
|---|-------|--------|-----|
| 1 | XSS via body_html | Gemini, Codex | Server-side strip + DOMPurify + sandboxed iframe |
| 2 | Missing RFC Message-ID | Gemini, Codex | Added `message_id TEXT UNIQUE` to emails |
| 3 | Tenant isolation | Codex | Composite FKs `(id, dealership_id)` |
| 4 | Auth JWT on send | Gemini | Explicit JWT verification flow documented |
| 5 | Webhook secret undocumented | DeepSeek | RESEND_WEBHOOK_SECRET env var + svix flow |
| 6 | No rate limit on send | DeepSeek, Perplexity | 50/hr dealership, 10/hr agent |
| 7 | Dots in handle = routing ambiguity | Gemini | No dots in handle, hyphen delimiter for agents |
| 8 | To header vs envelope | Gemini, Perplexity | Parse rcpt_to (envelope recipient) |
| 9 | Path traversal filename | Gemini, DeepSeek | UUID storage filename |
| 10 | Thread race condition | Gemini | Advisory lock + INSERT ON CONFLICT |
| 11 | is_read per-thread not per-user | Codex | New table email_thread_user_state |
| 12 | Unknown prefix → general inbox | Codex | Bounce unknown, don't route silently |
| 13 | Send before DB write | Codex | Outbox pattern: save first, then send |
| 14 | Webhook idempotency | Codex, Perplexity | email_webhook_events table + svix-id dedup |
| 15 | Webhook has body already | Gemini | Parse payload directly, no extra API call |
| 16 | RPC vs HTTP terminology | Gemini | Fixed to supabase.functions.invoke |
| 17 | System templates RLS | Codex | OR dealership_id IS NULL in policy |
| 18 | SPF/DKIM/DMARC validation | Perplexity | Check auth results, warn badge if fail |
| 19 | Monotonic status transitions | Codex | Status can only advance forward |
| 20 | MIME validation on attachments | Perplexity | Allowlist of safe MIME types |

## Out of Scope (Phase 2+)

- Gmail/Outlook OAuth connect
- Email scheduling
- Bulk email / campaigns
- Email analytics dashboard
- Auto-responders
- Shared mailboxes beyond dealership-level
- WhatsApp / Slack integration
- Bounce auto-suppression list (auto-disable addresses that bounce repeatedly)
