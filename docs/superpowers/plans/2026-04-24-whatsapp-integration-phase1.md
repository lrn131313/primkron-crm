# WhatsApp Integration — Phase 1 Implementation Plan (Scaffold)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Phase 1 of WhatsApp integration — complete DB schema, edge function scaffolds (accepting normalized payloads for dev testing, NOT wired to Meta yet), all UI components replicating WhatsApp Web look, all hooks with dual-shape optimistic cache, admin settings pages, activity-log integration, seed script, and tests — all behind a subscription feature gate. Phase 2 (real Meta Cloud API wiring) is a separate plan.

**Architecture:** 3-layer provider-agnostic — normalized DB shape + UI that never sees Meta payload + edge function adapters. Data model supports idempotent webhook replay (monotonic `status_rank`, event dedup table, DLQ). Follow CRM gold-standard patterns (Customer module for settings pages, `useCustomerMutations` dual-shape cache pattern for mutations, INV-1..INV-44 for UI).

**Tech Stack:** React 18 · Vite · TypeScript · Tailwind · shadcn/ui · TanStack Query v5 · React Router v6 · React Hook Form + Zod · Supabase (Postgres + Edge Functions Deno + Storage + Realtime) · Vitest · Playwright · Biome

**Spec:** `docs/superpowers/specs/2026-04-24-whatsapp-integration-design.md`

---

## File Structure

### New DB migrations (in `supabase/migrations/`)
- `20260424100000_whatsapp_accounts_phone_numbers.sql`
- `20260424100001_whatsapp_conversations_messages.sql`
- `20260424100002_whatsapp_templates_audit_optin_webhook.sql`
- `20260424100003_whatsapp_agent_access.sql`
- `20260424100004_whatsapp_subscription_feature.sql`
- `20260424100005_whatsapp_activity_log_types.sql`
- `20260424100006_whatsapp_rls.sql`

### New edge functions (in `supabase/functions/`)
- `whatsapp-webhook/` — normalized payload intake (Meta parsing lives here; Fază 1 accepts normalized JSON directly for dev testing)
- `whatsapp-send/` — normalized send; scaffold calls Meta Graph in Fază 2, in Fază 1 just updates DB to `sent` after delay
- `whatsapp-send-dispatcher/` — cron (pg_cron or Supabase Scheduled) that picks `pending` + `next_retry_at < now()`
- `whatsapp-media-cache/` — fetch signed URL, upload to Storage
- `whatsapp-embedded-signup/` — scaffold stub that accepts a mock onboarding payload
- `whatsapp-token-healthcheck/` — scaffold stub
- `whatsapp-template-sync/` — scaffold stub

### New TypeScript source
- `src/types/whatsapp.ts` — normalized shapes (Account, PhoneNumber, Conversation, Message, Template, AuditEntry, etc.)
- `src/lib/whatsapp/errors.ts` — Meta error code → Romanian copy mapping
- `src/lib/whatsapp/phone.ts` — E.164 normalization + customer match helper
- `src/lib/whatsapp/serviceWindow.ts` — 24h window calc
- `src/hooks/whatsapp/index.ts` — barrel
- `src/hooks/whatsapp/useWhatsAppAccounts.ts`
- `src/hooks/whatsapp/useWhatsAppNumbers.ts`
- `src/hooks/whatsapp/useWhatsAppConversations.ts`
- `src/hooks/whatsapp/useWhatsAppMessages.ts`
- `src/hooks/whatsapp/useWhatsAppMessageMutations.ts`
- `src/hooks/whatsapp/useWhatsAppTemplates.ts`
- `src/hooks/whatsapp/useWhatsAppUnread.ts`
- `src/hooks/whatsapp/useWhatsAppAudit.ts`
- `src/pages/messages/WhatsAppInbox.tsx`
- `src/pages/settings/whatsapp/WhatsAppSettingsPage.tsx`
- `src/pages/settings/whatsapp/WhatsAppNumberDetailPage.tsx`
- `src/components/whatsapp/*.tsx` (per spec §7)

### Modified files
- `src/pages/messages/MessagesPage.tsx` — add toggle tabs
- `src/App.tsx` — add `/settings/whatsapp` + `/settings/whatsapp/numbers/:id` routes
- `src/lib/queryKeys.ts` — add WhatsApp query keys
- `src/components/layout/AppSidebar.tsx` — ensure `/mesaje` unread badge aggregates WA unread too
- `supabase/config.toml` — register new edge functions

### New tests
- `src/test/whatsapp/hooks/*.test.ts`
- `src/test/whatsapp/lib/*.test.ts`
- `tests/e2e/whatsapp-inbox.spec.ts`
- `supabase/functions/whatsapp-webhook/index.test.ts`

### Seed script
- `scripts/seed-whatsapp.ts` — runs via `npm run seed:whatsapp`

---

## Conventions to follow

- **Romanian UI copy** (CLAUDE.md)
- **Biome only** (never ESLint)
- **Vitest** for unit/integration; **Playwright** for E2E
- **Customer module = gold standard** for settings pages (3-layer form, `useDetailPageTabs`, `DetailPageHeader`, `gap-5` shell — INV-36)
- **`h-8` card headers** (INV card-header rule)
- **INV-41:** mesajele WA ajung în `activity_log` pentru customer detail feed
- **INV-44:** FormStepper component pentru onboarding multi-step (dacă e nevoie)
- **Dual-shape optimistic cache** (`Customer[]` vs `InfiniteData<Page>`) — pattern `useCustomerMutations`
- **GitNexus:** înainte de orice task semantic, `gitnexus_impact({target, direction:"upstream"})`; înainte de commit, `gitnexus_detect_changes()`
- **TDD:** pentru lib-uri pure (phone, serviceWindow, errors), test-uri mai întâi; pentru UI, Playwright după ce componenta e scafoldată

---

## Epic 1 — Database foundation

### Task 1: Create `whatsapp_accounts` + `whatsapp_phone_numbers` tables

**Files:**
- Create: `supabase/migrations/20260424100000_whatsapp_accounts_phone_numbers.sql`

- [ ] **Step 1: Write migration**

```sql
CREATE TABLE whatsapp_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  waba_id text NOT NULL UNIQUE,
  business_account_name text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('meta_cloud','360dialog')) DEFAULT 'meta_cloud',
  access_token_encrypted text NOT NULL,
  encryption_key_id text,
  token_expires_at timestamptz,
  messaging_tier text CHECK (messaging_tier IN ('tier_1k','tier_10k','tier_100k','tier_unlimited')),
  messaging_limit int,
  onboarded_at timestamptz NOT NULL DEFAULT now(),
  coexistence_enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL CHECK (status IN ('active','token_expired','suspended','disconnected')) DEFAULT 'active',
  disconnected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_accounts_dealership_idx ON whatsapp_accounts(dealership_id);
CREATE INDEX whatsapp_accounts_status_idx ON whatsapp_accounts(status) WHERE status != 'active';

CREATE TABLE whatsapp_phone_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  phone_number_id text NOT NULL UNIQUE,
  display_phone_number text NOT NULL,
  verified_name text NOT NULL,
  assignment_mode text NOT NULL CHECK (assignment_mode IN ('shared','dedicated')) DEFAULT 'shared',
  default_assigned_agent_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_phone_numbers_account_idx ON whatsapp_phone_numbers(account_id);

CREATE TRIGGER whatsapp_accounts_updated_at BEFORE UPDATE ON whatsapp_accounts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER whatsapp_phone_numbers_updated_at BEFORE UPDATE ON whatsapp_phone_numbers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

- [ ] **Step 2: Apply migration**

```bash
npx supabase db push
```

Expected: migration applied, 2 tables created, verify with `psql -c "\dt whatsapp_*"`.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260424100000_whatsapp_accounts_phone_numbers.sql
git commit -m "feat(whatsapp): create accounts + phone_numbers tables"
```

---

### Task 2: Create `whatsapp_conversations` + `whatsapp_messages` with monotonic status guard

**Files:**
- Create: `supabase/migrations/20260424100001_whatsapp_conversations_messages.sql`

- [ ] **Step 1: Write migration**

```sql
CREATE TABLE whatsapp_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_number_id uuid NOT NULL REFERENCES whatsapp_phone_numbers(id) ON DELETE CASCADE,
  customer_phone_e164 text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  assigned_agent_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('open','closed','archived')) DEFAULT 'open',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_message_preview text,
  window_expires_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (phone_number_id, customer_phone_e164)
);

CREATE INDEX whatsapp_conversations_keyset_idx
  ON whatsapp_conversations(phone_number_id, last_message_at DESC, id DESC)
  WHERE deleted_at IS NULL;
CREATE INDEX whatsapp_conversations_customer_idx ON whatsapp_conversations(customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX whatsapp_conversations_assigned_idx ON whatsapp_conversations(assigned_agent_id) WHERE assigned_agent_id IS NOT NULL;

CREATE TABLE whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  external_id text,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  type text NOT NULL CHECK (type IN (
    'text','image','video','audio','document','location',
    'contacts','sticker','reaction','template','interactive'
  )),
  body_text text,
  media_id text,
  media_mime text,
  media_sha256 text,
  storage_path text,
  reply_to_external_id text,
  reaction_emoji text,
  template_name text,
  template_language text,
  interactive_payload jsonb,
  status text NOT NULL CHECK (status IN ('pending','sent','delivered','read','failed')) DEFAULT 'pending',
  status_rank int NOT NULL DEFAULT 0,
  error_code text,
  error_message text,
  retry_count int NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  timestamp timestamptz NOT NULL DEFAULT now(),
  read_in_crm_at timestamptz,
  sender_agent_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  raw_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX whatsapp_messages_external_idx
  ON whatsapp_messages(external_id) WHERE external_id IS NOT NULL;
CREATE INDEX whatsapp_messages_conversation_idx
  ON whatsapp_messages(conversation_id, timestamp DESC);
CREATE INDEX whatsapp_messages_pending_idx
  ON whatsapp_messages(next_retry_at)
  WHERE status IN ('pending','failed') AND retry_count < 5;

-- Monotonic status_rank guard: status can only advance forward
CREATE OR REPLACE FUNCTION whatsapp_messages_enforce_status_rank() RETURNS trigger AS $$
BEGIN
  IF NEW.status_rank < OLD.status_rank THEN
    -- reject the regression — keep OLD
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER whatsapp_messages_status_monotonic
  BEFORE UPDATE OF status, status_rank ON whatsapp_messages
  FOR EACH ROW EXECUTE FUNCTION whatsapp_messages_enforce_status_rank();

CREATE TRIGGER whatsapp_conversations_updated_at BEFORE UPDATE ON whatsapp_conversations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

- [ ] **Step 2: Apply, verify, commit**

```bash
npx supabase db push
git add supabase/migrations/20260424100001_whatsapp_conversations_messages.sql
git commit -m "feat(whatsapp): conversations + messages with monotonic status guard"
```

---

### Task 3: Create `whatsapp_templates`, `whatsapp_audit_log`, `whatsapp_optin_log`, `whatsapp_webhook_events`, `whatsapp_webhook_dlq`

**Files:**
- Create: `supabase/migrations/20260424100002_whatsapp_templates_audit_optin_webhook.sql`

- [ ] **Step 1: Write migration**

```sql
CREATE TABLE whatsapp_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES whatsapp_accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  language text NOT NULL,
  category text NOT NULL CHECK (category IN ('marketing','utility','authentication')),
  status text NOT NULL CHECK (status IN ('approved','pending','rejected','paused')) DEFAULT 'pending',
  rejection_reason text,
  body text NOT NULL,
  header_type text CHECK (header_type IN ('text','image','video','document','location')),
  buttons jsonb,
  variables_count int NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, name, language)
);

CREATE INDEX whatsapp_templates_account_approved_idx
  ON whatsapp_templates(account_id) WHERE status = 'approved';

CREATE TABLE whatsapp_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN (
    'send','assign','template_use','onboard','disconnect','token_rotate','purge'
  )),
  target_table text,
  target_id uuid,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_audit_log_dealership_idx
  ON whatsapp_audit_log(dealership_id, created_at DESC);

CREATE TABLE whatsapp_optin_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
  optin_source text NOT NULL CHECK (optin_source IN ('inbound_first_message','manual','import_history')),
  captured_at timestamptz NOT NULL DEFAULT now(),
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX whatsapp_optin_log_conversation_idx ON whatsapp_optin_log(conversation_id);

CREATE TABLE whatsapp_webhook_events (
  event_id text PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  payload jsonb NOT NULL
);

CREATE INDEX whatsapp_webhook_events_unprocessed_idx
  ON whatsapp_webhook_events(received_at) WHERE processed_at IS NULL;

CREATE TABLE whatsapp_webhook_dlq (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL,
  payload jsonb NOT NULL,
  error_message text NOT NULL,
  attempts int NOT NULL DEFAULT 1,
  first_failed_at timestamptz NOT NULL DEFAULT now(),
  last_failed_at timestamptz NOT NULL DEFAULT now()
);
```

- [ ] **Step 2: Apply + commit**

---

### Task 4: Create `whatsapp_agent_number_access`

**Files:**
- Create: `supabase/migrations/20260424100003_whatsapp_agent_access.sql`

- [ ] **Step 1: Write**

```sql
CREATE TABLE whatsapp_agent_number_access (
  agent_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  phone_number_id uuid NOT NULL REFERENCES whatsapp_phone_numbers(id) ON DELETE CASCADE,
  can_send boolean NOT NULL DEFAULT true,
  can_assign boolean NOT NULL DEFAULT false,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (agent_id, phone_number_id)
);

CREATE INDEX whatsapp_agent_number_access_phone_idx
  ON whatsapp_agent_number_access(phone_number_id);
```

- [ ] **Step 2: Apply + commit**

---

### Task 5: Add `whatsapp_integration` subscription feature flag

**Files:**
- Create: `supabase/migrations/20260424100004_whatsapp_subscription_feature.sql`

Check `subscription_plans` structure first: `psql -c "\d subscription_plans"`. If `features` is already `jsonb`, default for existing plans gets the flag.

- [ ] **Step 1: Write**

```sql
-- Add whatsapp_integration: false to all existing plans
UPDATE subscription_plans
SET features = features || '{"whatsapp_integration": false}'::jsonb
WHERE NOT (features ? 'whatsapp_integration');

-- Enable on "pro" / "enterprise" (or whatever the tier naming is)
UPDATE subscription_plans
SET features = jsonb_set(features, '{whatsapp_integration}', 'true'::jsonb)
WHERE tier_key IN ('pro','enterprise');
```

If `tier_key` column doesn't exist, use `name ILIKE '%pro%' OR name ILIKE '%enterprise%'`. Inspect with `\d subscription_plans` before writing.

- [ ] **Step 2: Apply + commit**

---

### Task 6: Extend `activity_log` type literals for WhatsApp events

**Files:**
- Create: `supabase/migrations/20260424100005_whatsapp_activity_log_types.sql`

Check `activity_log.type` CHECK constraint first: `psql -c "SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname LIKE 'activity_log%type%';"`.

- [ ] **Step 1: Write (pattern — adjust CHECK to include existing types + new)**

```sql
ALTER TABLE activity_log DROP CONSTRAINT IF EXISTS activity_log_type_check;

ALTER TABLE activity_log ADD CONSTRAINT activity_log_type_check
  CHECK (type IN (
    -- existing types here, from \d inspection --
    'whatsapp_message_sent',
    'whatsapp_message_received'
  ));
```

- [ ] **Step 2: Apply + commit**

---

### Task 7: RLS policies

**Files:**
- Create: `supabase/migrations/20260424100006_whatsapp_rls.sql`

- [ ] **Step 1: Write**

```sql
ALTER TABLE whatsapp_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_agent_number_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_optin_log ENABLE ROW LEVEL SECURITY;

-- Helper: current user's dealership_id
-- (Assume existing helper current_dealership_id() OR inline subquery on profiles)

-- accounts: members of dealership read; admin writes
CREATE POLICY "whatsapp_accounts_read" ON whatsapp_accounts FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid()));
CREATE POLICY "whatsapp_accounts_admin_write" ON whatsapp_accounts FOR ALL
  USING (dealership_id IN (
    SELECT dealership_id FROM profiles
    WHERE id = auth.uid() AND role IN ('owner','admin')
  ));

-- phone_numbers: mirror accounts
CREATE POLICY "whatsapp_phone_numbers_read" ON whatsapp_phone_numbers FOR SELECT
  USING (account_id IN (
    SELECT id FROM whatsapp_accounts
    WHERE dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  ));
CREATE POLICY "whatsapp_phone_numbers_admin_write" ON whatsapp_phone_numbers FOR ALL
  USING (account_id IN (
    SELECT id FROM whatsapp_accounts
    WHERE dealership_id IN (
      SELECT dealership_id FROM profiles
      WHERE id = auth.uid() AND role IN ('owner','admin')
    )
  ));

-- conversations: agent sees via access or default_assigned; admin sees all
CREATE POLICY "whatsapp_conversations_read" ON whatsapp_conversations FOR SELECT
  USING (
    deleted_at IS NULL AND
    phone_number_id IN (
      SELECT pn.id FROM whatsapp_phone_numbers pn
      JOIN whatsapp_accounts a ON a.id = pn.account_id
      LEFT JOIN whatsapp_agent_number_access ana
        ON ana.phone_number_id = pn.id AND ana.agent_id = auth.uid()
      WHERE a.dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
        AND (
          EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('owner','admin'))
          OR ana.agent_id IS NOT NULL
          OR pn.default_assigned_agent_id = auth.uid()
        )
    )
  );

-- messages: cascade via conversation
CREATE POLICY "whatsapp_messages_read" ON whatsapp_messages FOR SELECT
  USING (conversation_id IN (SELECT id FROM whatsapp_conversations));  -- RLS on conversations does the filter

-- templates: readable by dealership; writable by admin
CREATE POLICY "whatsapp_templates_read" ON whatsapp_templates FOR SELECT
  USING (account_id IN (
    SELECT id FROM whatsapp_accounts
    WHERE dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  ));

-- agent access matrix: admin only
CREATE POLICY "whatsapp_agent_number_access_admin" ON whatsapp_agent_number_access FOR ALL
  USING (phone_number_id IN (
    SELECT pn.id FROM whatsapp_phone_numbers pn
    JOIN whatsapp_accounts a ON a.id = pn.account_id
    WHERE a.dealership_id IN (
      SELECT dealership_id FROM profiles
      WHERE id = auth.uid() AND role IN ('owner','admin')
    )
  ));

-- audit log + optin log: read by dealership members
CREATE POLICY "whatsapp_audit_log_read" ON whatsapp_audit_log FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY "whatsapp_optin_log_read" ON whatsapp_optin_log FOR SELECT
  USING (conversation_id IN (SELECT id FROM whatsapp_conversations));

-- all INSERT/UPDATE on conversations, messages, templates, audit, optin, webhook_events/dlq
-- happen via service role (edge functions) — default is no policy = deny, service role bypasses
```

- [ ] **Step 2: Apply + commit**

---

## Epic 2 — Types & lib

### Task 8: Add Supabase generated types

- [ ] Run `npx supabase gen types typescript --local > src/integrations/supabase/types.ts` (or via `genTypes` script in package.json)
- [ ] Commit

### Task 9: Normalized TypeScript types

**Files:**
- Create: `src/types/whatsapp.ts`

Mirror DB schema as TypeScript types plus augmentation shapes (e.g. ConversationWithPreview, MessageWithReactions). Export branded types where helpful: `E164Phone = string & { __brand: 'E164' }`.

- [ ] Write the types module, keep it ~200 lines, one type per table, barrel-export.
- [ ] Commit

### Task 10: Phone E.164 normalization + customer match

**Files:**
- Create: `src/lib/whatsapp/phone.ts`
- Create: `src/test/whatsapp/lib/phone.test.ts`

- [ ] **TDD:** write test first for `toE164(input, defaultCountry='RO')` handling `0712...`, `+40712...`, `40712...`, whitespace, formatted variants
- [ ] Implement using `libphonenumber-js` (already a dep — verify via `package.json`, else install)
- [ ] Write `findCustomerByPhone(supabase, e164)` that queries `customers` table on all phone columns
- [ ] Run tests, commit

### Task 11: Service window helper

**Files:**
- Create: `src/lib/whatsapp/serviceWindow.ts`
- Create: `src/test/whatsapp/lib/serviceWindow.test.ts`

Pure functions:
```ts
export type ServiceWindowState =
  | { open: true; expiresAt: Date; remainingMs: number }
  | { open: false };

export function evaluateServiceWindow(expiresAt: Date | null, now = new Date()): ServiceWindowState;
export function formatRemaining(ms: number): string;  // "23h 45m"
```

- [ ] TDD + commit

### Task 12: Meta error code → Romanian copy

**Files:**
- Create: `src/lib/whatsapp/errors.ts`
- Create: `src/test/whatsapp/lib/errors.test.ts`

```ts
export interface WhatsAppErrorCopy {
  message: string;
  recoveryCta?: string;
  severity: 'info' | 'warning' | 'error';
}
export function mapMetaError(code: string | number): WhatsAppErrorCopy;
```

Populate table from spec §8 error taxonomy. Default fallback „Eroare la trimitere. Reîncearcă.".

- [ ] TDD + commit

---

## Epic 3 — Edge functions scaffold

### Task 13: `whatsapp-webhook` edge function (normalized intake)

**Files:**
- Create: `supabase/functions/whatsapp-webhook/index.ts`
- Create: `supabase/functions/whatsapp-webhook/lib/idempotency.ts`
- Create: `supabase/functions/whatsapp-webhook/lib/normalizer.ts` (stub — Fază 2 parses Meta)
- Create: `supabase/functions/whatsapp-webhook/__fixtures__/normalized-inbound-text.json`
- Create: `supabase/functions/whatsapp-webhook/index.test.ts` (Deno test)
- Modify: `supabase/config.toml` (register function)

Fază 1 accepts the normalized shape directly in POST body — simulates what the Meta parser will produce in Fază 2. Lets us test DB path end-to-end without Meta.

- [ ] Write function skeleton that:
  1. Parses normalized JSON (schema validated with Zod or hand-written guard)
  2. `INSERT ... ON CONFLICT DO NOTHING` into `whatsapp_webhook_events` for dedup
  3. Upserts conversation (match customer via `findCustomerByPhone`)
  4. Inserts message with `status_rank` computed from status
  5. Inserts `activity_log` row if `customer_id` matched
  6. Inserts `whatsapp_optin_log` if first inbound message in conversation
  7. `UPDATE whatsapp_webhook_events SET processed_at = now()`
  8. On exception → insert into DLQ
- [ ] Deno tests on fixture payloads (text, image with media, status update delivered, status update read, duplicate event)
- [ ] Verify DB state after each test
- [ ] Commit

### Task 14: `whatsapp-send` edge function + `whatsapp-send-dispatcher` cron

**Files:**
- Create: `supabase/functions/whatsapp-send/index.ts`
- Create: `supabase/functions/whatsapp-send-dispatcher/index.ts`

Fază 1:
- `whatsapp-send` validates agent access + window + inserts pending message in DB
- `whatsapp-send-dispatcher` (Fază 1 stub): picks pending → marks `sent` after 1s delay + emits a webhook-style insert to simulate delivered after 3s (for dev UX demo)

Fază 2 replaces dispatcher with Meta Graph API call.

- [ ] Write functions; write Deno tests; commit

### Task 15: `whatsapp-media-cache` scaffold

**Files:**
- Create: `supabase/functions/whatsapp-media-cache/index.ts`
- Create: `supabase/storage/whatsapp-media` (private bucket via `supabase storage create-bucket whatsapp-media --public=false`)
- Create: `supabase/migrations/20260424100007_whatsapp_media_bucket_policy.sql` (RLS on `storage.objects` for this bucket)

Fază 1: accepts a `message_id` + mocked media bytes; uploads to bucket; updates `storage_path`. Signed URL helper also here.

- [ ] Scaffold + bucket policy; commit

### Task 16: Scaffold the remaining edge functions

- `whatsapp-embedded-signup/` — accepts mocked `{waba_id, phone_number_id, display_phone_number, verified_name}`, inserts `whatsapp_accounts` + `whatsapp_phone_numbers` + `whatsapp_audit_log` (`action='onboard'`)
- `whatsapp-token-healthcheck/` — empty cron handler, logs „Fază 2 will check Meta Graph"
- `whatsapp-template-sync/` — empty handler

- [ ] Scaffold all three, register in `config.toml`, commit

---

## Epic 4 — React hooks

Each hook follows the TanStack Query v5 pattern from existing CRM hooks. Register query keys in `src/lib/queryKeys.ts`.

### Task 17: `useWhatsAppAccounts` + `useWhatsAppNumbers`

**Files:**
- Create: `src/hooks/whatsapp/useWhatsAppAccounts.ts`
- Create: `src/hooks/whatsapp/useWhatsAppNumbers.ts`
- Modify: `src/lib/queryKeys.ts`

Accounts: scoped by current user's dealership. Numbers: scoped by selected account or all numbers the agent can access.

- [ ] Implement + Vitest: mock supabase, assert correct query key, RLS filter
- [ ] Commit

### Task 18: `useWhatsAppConversations` — infinite keyset pagination

**Files:**
- Create: `src/hooks/whatsapp/useWhatsAppConversations.ts`
- Create: `src/test/whatsapp/hooks/useWhatsAppConversations.test.ts`

`useInfiniteQuery` with keyset cursor `(last_message_at, id)`; pageSize 50.

- [ ] TDD + commit

### Task 19: `useWhatsAppMessages` — realtime

Subscribe to Postgres Changes on `whatsapp_messages` filtered by `conversation_id`. Dedupe via `external_id`.

- [ ] Implement + commit

### Task 20: `useWhatsAppMessageMutations` — DUAL-SHAPE optimistic cache

**Files:**
- Create: `src/hooks/whatsapp/useWhatsAppMessageMutations.ts`
- Create: `src/test/whatsapp/hooks/useWhatsAppMessageMutations.test.ts`

CRITICAL: follow `src/hooks/useCustomerMutations.ts` exactly for dual-shape handling (`Message[]` vs `InfiniteData<MessagePage>`). Per-row rollback on error.

Mutations exposed:
- `sendText(conversationId, body)`
- `sendMedia(conversationId, { type, file })`
- `sendTemplate(conversationId, templateName, variables)`
- `markReadInCrm(conversationId)` — updates `read_in_crm_at` on all inbound messages
- `assignAgent(conversationId, agentId | null)`

- [ ] Read `useCustomerMutations.ts` before writing; mirror its onMutate/onError/onSettled shape
- [ ] Tests for both cache shapes (flat + InfiniteData) with rollback
- [ ] Commit

### Task 21: `useWhatsAppTemplates`, `useWhatsAppUnread`, `useWhatsAppAudit`

- Templates: list with filter `status='approved'` by default
- Unread: subquery count via `COUNT(*) WHERE direction='in' AND read_in_crm_at IS NULL` aggregated per conversation, exposed as `{ [conversationId]: number }`
- Audit: paginated list per dealership

- [ ] Implement all three + tests + commit

---

## Epic 5 — UI components

Reference DESIGN-SYSTEM.md + INV-1..INV-44 for every component. Romanian copy.

### Task 22: Refactor `MessagesPage.tsx` with toggle tabs

**Files:**
- Modify: `src/pages/messages/MessagesPage.tsx`
- Create: `src/pages/messages/WhatsAppInbox.tsx`

Tabs using shadcn `<Tabs>`. URL query `?tab=intern|whatsapp`. Feature gate via `useFeatureAccess('whatsapp_integration')` — if false, tab „WhatsApp" is hidden.

- [ ] Scaffold `WhatsAppInbox.tsx` as placeholder; implement tabs in `MessagesPage`
- [ ] Playwright smoke: tab renders, tab switch works
- [ ] Commit

### Task 23: `ConversationList` + `ConversationListItem`

**Files:**
- Create: `src/components/whatsapp/ConversationList.tsx`
- Create: `src/components/whatsapp/ConversationListItem.tsx`

Uses `useWhatsAppConversations` + `useWhatsAppUnread`. Search bar (ILIKE via server). Keyset pagination via `IntersectionObserver` trigger.

- [ ] Implement + Playwright: list renders seeded conversations, search filters, unread badge visible
- [ ] Commit

### Task 24: `WhatsAppChatPanel` + `WhatsAppMessageBubble`

**Files:**
- Create: `src/components/whatsapp/WhatsAppChatPanel.tsx`
- Create: `src/components/whatsapp/WhatsAppMessageBubble.tsx`

Bubbles: left=inbound, right=outbound. Date separators. Reply-to block. Reactions rendered as overlays. Status bifele (sent=gray/delivered=gray/read=blue).

- [ ] Implement; Playwright: scroll, bifele update on realtime change
- [ ] Commit

### Task 25: `WhatsAppMessageInput` + `TemplatePicker` + `ServiceWindowBadge`

**Files:**
- Create: `src/components/whatsapp/WhatsAppMessageInput.tsx`
- Create: `src/components/whatsapp/TemplatePicker.tsx`
- Create: `src/components/whatsapp/ServiceWindowBadge.tsx`

Input disabled when `!serviceWindow.open`. TemplatePicker always available (only approved templates). Badge countdown live-updated.

- [ ] Implement + commit

### Task 26: `MediaPreview` + attachment flow

**Files:**
- Create: `src/components/whatsapp/MediaPreview.tsx`

Handle image (lightbox), video (inline HTML5 player), document (download link), audio (playback). Signed URLs from `whatsapp-media-cache` edge fn.

- [ ] Implement + commit

### Task 27: `AssignmentDropdown` + `PhoneNumberSwitcher` + `CustomerLinkBadge`

- AssignmentDropdown: select agent from dealership members; mutation `assignAgent`
- PhoneNumberSwitcher: dropdown when agent has access to >1 number
- CustomerLinkBadge: shows linked customer name + link; or „Creează client" CTA with dialog

- [ ] Implement trio + commit

### Task 28: `ReconnectBanner` + `MessagingQuotaBadge`

- ReconnectBanner: visible when `account.status='token_expired'`; admin-only CTA
- MessagingQuotaBadge: admin-only, shows `messaging_tier` + usage today

- [ ] Implement + commit

### Task 29: Activity-log entries on customer detail

**Files:**
- Modify: customer activity feed component (check existing path — likely `src/components/customers/CustomerActivityTab.tsx` or similar)

Ensure `whatsapp_message_sent` / `whatsapp_message_received` types render with appropriate icon (MessageSquare for WA, green WA accent) + copy „WhatsApp primit" / „WhatsApp trimis".

- [ ] Integrate per INV-41; verify on Playwright
- [ ] Commit

---

## Epic 6 — Settings pages

### Task 30: `/settings/whatsapp` index

**Files:**
- Create: `src/pages/settings/whatsapp/WhatsAppSettingsPage.tsx`
- Modify: `src/App.tsx` (add route, subscription-gated)

Lists all `whatsapp_accounts` + `whatsapp_phone_numbers` for the dealership. „Conectează număr" button opens mocked Embedded Signup dialog that calls `whatsapp-embedded-signup`.

- [ ] Implement + Playwright: empty state, after connect dialog → listing appears
- [ ] Commit

### Task 31: `/settings/whatsapp/numbers/:id` detail page (Customer gold-standard pattern)

**Files:**
- Create: `src/pages/settings/whatsapp/WhatsAppNumberDetailPage.tsx`

Tabs: Info, Agenți (matrix toggle), Audit. Use `useDetailPageTabs` + `DetailPageHeader` from existing infrastructure. `gap-5` shell (INV-36), `h-8` card headers.

- [ ] Implement + commit

### Task 32: `DisconnectNumberDialog`

**Files:**
- Create: `src/components/whatsapp/DisconnectNumberDialog.tsx`

Two options: Soft-disconnect vs Full-purge. Full-purge requires typing the phone number verbatim.

- [ ] Implement + Playwright; commit

### Task 33: `OnboardingFlow` stub

**Files:**
- Create: `src/components/whatsapp/OnboardingFlow.tsx`

Fază 1: mock dialog that lets admin enter `waba_id`, `phone_number_id`, `display_phone_number`, `verified_name`, submits to `whatsapp-embedded-signup`. Fază 2 replaces with real JS SDK popup.

- [ ] Implement + commit

---

## Epic 7 — Seed + tests + verification

### Task 34: Seed script

**Files:**
- Create: `scripts/seed-whatsapp.ts`
- Modify: `package.json` (add `seed:whatsapp` script)

Seeds for currently logged-in dealership: 1 account, 2 phone numbers (1 shared, 1 dedicated), 15 conversations (mix of linked + unlinked customers), ~200 messages spread over 30 days (text/image/doc/audio), 5 templates (3 approved, 1 pending, 1 rejected), agent access rows.

- [ ] Implement + run + verify in UI
- [ ] Commit

### Task 35: Playwright E2E — happy path

**Files:**
- Create: `tests/e2e/whatsapp-inbox.spec.ts`

Flows:
- Admin: login → `/settings/whatsapp` → mock onboard → number visible
- Agent: login → `/mesaje?tab=whatsapp` → select conversation → send text → see optimistic → see `sent` → see `delivered` (simulated by dispatcher) → see `read`
- Template send when window expired
- Assignment change
- Media preview

- [ ] Write + run; commit

### Task 36: Regression sweep

- [ ] Run `npx tsc --noEmit` — expect zero errors
- [ ] Run `npx vitest run` — expect all existing 1090 + new tests green
- [ ] Run `npx playwright test` — all green
- [ ] Browser verify on `http://localhost:8080` via Brave DevTools MCP — zero console errors on `/mesaje`, `/settings/whatsapp`
- [ ] Commit any fixes

### Task 37: GitNexus re-index + memory update

- [ ] `npx gitnexus analyze --skip-agents-md --embeddings`
- [ ] Update `MEMORY.md` project_next_session.md with Fază 1 shipped
- [ ] Add new invariants if any surfaced (likely none — Fază 1 follows Customer gold-standard strictly)

---

## Self-Review

**Spec coverage:** Each spec section maps to tasks —
- §2 scope v1: all features covered in Epics 4-6
- §4 architecture: Epics 2-3 provide adapters, Epic 1 DB
- §5 data model: Epic 1 migrations (Tasks 1-7)
- §6 onboarding: Task 16 (scaffold fn) + Task 33 (UI)
- §7 UI: Tasks 22-33
- §8 flows: edge fns Tasks 13-14 + hooks Task 20
- §9 multi-tenant + gating: Task 5 feature flag + Task 22 gated tab
- §11 testing: distributed across all tasks + Task 35-36
- §13 production concerns: #1 idempotency (Task 13), #2 token rotation (Task 16 healthcheck stub + Task 28 banner), #3 templates (Task 16 sync stub + Task 25 picker), #4 tiers (Task 28 quota badge), #5 rate limit (Task 14 dispatcher), #6 media (Task 15), #7 GDPR (Task 32 purge), #8 cache (Task 20), #9 unread (Task 21), #10 audit (Tasks 3, 13, 14, 16 + 21 consumer), #11 coexistence uncertainty (documented — Fază 2 verification)

**Placeholder scan:** No TBDs. Task 5 + Task 6 require small investigations (existing schema introspection) — both are explicit, with exact command. Fază 2 is flagged out-of-scope.

**Type consistency:** `useWhatsAppMessageMutations.sendText` signature matches Task 20 examples; `status_rank` CHECK values match TypeScript union in Task 9.

---

## Execution Choice

Per user's standing instruction ("fa tu totul, nu mă mai întreba"), execution proceeds inline via `superpowers:executing-plans` starting at Task 1. Incremental commits; no approval gates. Progress reported at session end.
