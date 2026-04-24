# WhatsApp Integration — Design Spec

**Data:** 2026-04-24
**Status:** Approved (brainstorm + post-review revision)
**Target:** `/mesaje` cu toggle între chat intern (existent) și WhatsApp Business (nou)

---

## 1. Problem statement

Dealership-urile comunică majoritar cu clienții pe WhatsApp. Azi aceste conversații trăiesc pe telefoanele agenților, invizibile pentru CRM. Vrem un inbox integrat care:

- Reversează decizia veche „No WhatsApp" (decisions log rejection #1).
- Permite dealership-urilor să conecteze unul sau mai multe numere WA Business prin produsul nostru.
- Arată o interfață inspirată de WhatsApp Web, reconstruită în React.
- Păstrează aplicația WhatsApp Business pe telefonul agentului (via Coexistence).
- Se activează doar pe planurile de abonament care includ feature-ul.
- Oferă audit + managerial visibility peste activitatea WA a agenților.

---

## 2. Scope

### In v1

- Toggle pe `/mesaje` între „Chat intern" și „WhatsApp"
- Listă conversații WA: search (ILIKE v1), unread badge, preview, timestamp, avatar, keyset pagination
- Panou chat: bule, date separators, reply-to, bifele sent/delivered/read
- Trimite: text, imagini, video, documente, audio, locații, contacte (vCard)
- Primește: toate de mai sus + stickere + reactions (receive-only v1)
- Template picker cu categoriile Marketing / Utility / Authentication (approved templates only) + quick-reply buttons când template-ul le conține
- Indicator vizibil al ferestrei de 24h („Răspuns liber 23h 45m" / „Doar template")
- Auto-link la `customers` prin E.164; one-click „Creează client nou"
- Assignment per conversație: shared pool sau dedicated agent
- Notificări in-browser: tab-title blink + sound (v1), Web Push amânat
- Căutare ILIKE pe text (tsvector amânat)
- Subscription gate pe plan
- Onboarding Coexistence Embedded Signup
- Integrare cu `activity_log` (INV-41): mesaje WA primite/trimise apar în Activity feed pe customer detail
- Audit log separat pentru acțiuni agent (send, assignment change, template use, token ops)
- Offboarding flow: soft-disconnect (păstrează istoric, blochează send) + full-purge (admin + confirm)
- Token rotation automatizat + UI reconnect banner

### Out v1 (explicit)

- **Reactions send** (doar receive v1)
- **Interactive messages ad-hoc** — doar butoane via template approved
- Grupuri WhatsApp
- Voice / video calls
- Status / Stories
- WhatsApp Payments
- Last seen / online
- Typing indicator end-to-end cu clienții
- View-once / disappearing messages
- Import istoric > 180 zile
- Multi-provider activ simultan pe un număr
- Auto-responder / chatbot AI
- Numere din Nigeria / Africa de Sud
- **Search tsvector** (amânat — v2)
- **Web Push notifications** (amânat — v2)
- **Adapter 360dialog** — Plan B scris, nu codat (scafoldăm doar interfața provider-agnostic)

---

## 3. Key technical finding — Coexistence

Meta a lansat în 2025 **Coexistence** prin Embedded Signup:

- Un număr rulează simultan pe WhatsApp Business App (telefon) și pe Cloud API.
- La prima conectare, Meta sincronizează ultimele 180 zile de 1:1 chats + contactele.
- Mesajele se oglindesc bidirectional: client ↔ app ↔ API ↔ CRM.

**Caveats:**
- WA Business App v2.24.17+ obligatoriu.
- Throughput fix 20 msg/sec per număr → necesită agent-side backpressure.
- Grupurile nu se sincronizează.
- Necesită Embedded Signup oficial.
- Coexistence doar via Cloud API direct, nu garantat via BSP.
- **Incertitudine:** dacă agentul citește un inbound pe telefon, nu e clar dacă Meta emite un `read` webhook către API. Documentăm ca known limitation; în caz negativ, CRM-ul marchează ca „citit" doar când e deschis în UI. Verificat în Fază 2 pe număr de test.

---

## 4. Architecture — 3 straturi provider-agnostic

```
┌─ UI (React + Tailwind + shadcn)      WhatsApp-Web replica
│
├─ Adapter intern normalizat            Shape-ul intern: coloane normalizate = contractul
│   ↕ (raw_payload păstrat doar pt forensics; nu e citit de UI)
│
├─ Edge Functions (Supabase Deno)
│   ├─ whatsapp-webhook-meta            Payload Meta → normalizat → DB (idempotent)
│   ├─ whatsapp-send                    Normalizat → Meta Graph API (cu retry backoff)
│   ├─ whatsapp-send-dispatcher         Dequeue pending → respectă 20 msg/sec rate limit
│   ├─ whatsapp-media-cache             Download media (expiră 5min) → Supabase Storage
│   ├─ whatsapp-embedded-signup         OAuth Coexistence onboarding
│   ├─ whatsapp-template-sync           Sync templates + status updates (cron + webhook)
│   └─ whatsapp-token-healthcheck       Cron daily — detectează 401, marchează account status
│
└─ Postgres (Supabase) + Storage (private bucket)
```

**Provider swap:** la 360dialog, se înlocuiesc doar edge functions-urile Meta-specifice. Contractul = coloanele normalizate; `raw_payload` este provider-shaped și NU e citit de UI sau hooks.

---

## 5. Data model

### Noi tabele

```sql
whatsapp_accounts
  id uuid PK
  dealership_id uuid FK dealerships
  waba_id text UNIQUE
  business_account_name text
  provider text CHECK IN ('meta_cloud','360dialog')
  access_token_encrypted text            -- Supabase Vault
  encryption_key_id text
  token_expires_at timestamptz nullable  -- pt detecție rotation
  messaging_tier text                    -- 'tier_1k'|'tier_10k'|'tier_100k'|'tier_unlimited'
  messaging_limit int                    -- numeric limit zilnic business-initiated
  onboarded_at timestamptz
  coexistence_enabled boolean DEFAULT true
  status text                            -- 'active'|'token_expired'|'suspended'|'disconnected'
  disconnected_at timestamptz nullable   -- soft-disconnect timestamp
  created_at, updated_at

whatsapp_phone_numbers
  id uuid PK
  account_id uuid FK whatsapp_accounts
  phone_number_id text UNIQUE            -- Meta phone number ID
  display_phone_number text              -- E.164
  verified_name text                     -- numele aprobat de Meta (singura denumire — n-avem friendly_name)
  assignment_mode text CHECK IN ('shared','dedicated')
  default_assigned_agent_id uuid FK profiles nullable
  created_at, updated_at

whatsapp_conversations
  id uuid PK
  phone_number_id uuid FK whatsapp_phone_numbers
  customer_phone_e164 text
  customer_id uuid FK customers nullable
  assigned_agent_id uuid FK profiles nullable
  status text CHECK IN ('open','closed','archived')
  last_message_at timestamptz
  last_message_preview text
  window_expires_at timestamptz          -- 24h service window
  deleted_at timestamptz nullable        -- GDPR soft-delete
  created_at, updated_at
  UNIQUE (phone_number_id, customer_phone_e164)
  INDEX (phone_number_id, last_message_at DESC, id DESC)  -- keyset pagination

whatsapp_messages
  id uuid PK
  conversation_id uuid FK whatsapp_conversations
  external_id text                       -- Meta message ID
  direction text CHECK IN ('in','out')
  type text CHECK IN (
    'text','image','video','audio','document','location',
    'contacts','sticker','reaction','template','interactive'
  )
  body_text text nullable
  media_id text nullable
  media_mime text nullable
  media_sha256 text nullable
  storage_path text nullable
  reply_to_external_id text nullable     -- și pentru reactions: apointă mesajul reacționat
  reaction_emoji text nullable           -- doar când type='reaction'
  template_name text nullable
  template_language text nullable
  interactive_payload jsonb nullable
  status text CHECK IN ('pending','sent','delivered','read','failed')
  status_rank int                        -- 0=pending,1=sent,2=delivered,3=read,4=failed (monotonic)
  error_code text nullable
  error_message text nullable
  retry_count int DEFAULT 0
  next_retry_at timestamptz nullable
  sent_at, delivered_at, read_at, timestamp timestamptz
  read_in_crm_at timestamptz nullable    -- pt unread calc (agent a deschis conversația)
  sender_agent_id uuid FK profiles nullable
  raw_payload jsonb                      -- forensics, NU citit de UI
  created_at
  UNIQUE (external_id) WHERE external_id IS NOT NULL
  INDEX (conversation_id, timestamp DESC)

whatsapp_webhook_events
  event_id text PK                       -- Meta event ID pt idempotency
  received_at timestamptz
  processed_at timestamptz nullable
  payload jsonb
  -- Purge după 30 zile

whatsapp_webhook_dlq
  id uuid PK
  event_id text
  payload jsonb
  error_message text
  attempts int
  first_failed_at, last_failed_at timestamptz

whatsapp_templates
  id uuid PK
  account_id uuid FK whatsapp_accounts
  name text
  language text
  category text CHECK IN ('marketing','utility','authentication')
  status text                            -- 'approved','pending','rejected','paused'
  rejection_reason text nullable
  body text
  header_type text nullable
  buttons jsonb
  variables_count int
  synced_at timestamptz
  UNIQUE (account_id, name, language)

whatsapp_agent_number_access
  agent_id uuid FK profiles
  phone_number_id uuid FK whatsapp_phone_numbers
  can_send boolean DEFAULT true
  can_assign boolean DEFAULT false
  added_at timestamptz
  PRIMARY KEY (agent_id, phone_number_id)

whatsapp_audit_log
  id uuid PK
  dealership_id uuid FK dealerships
  actor_id uuid FK profiles nullable      -- null = sistem
  action text                             -- 'send','assign','template_use','onboard','disconnect','token_rotate'
  target_table text nullable
  target_id uuid nullable
  meta jsonb                              -- context (template_name, old/new agent, etc.)
  created_at timestamptz

whatsapp_optin_log
  id uuid PK
  conversation_id uuid FK whatsapp_conversations
  optin_source text                       -- 'inbound_first_message','manual','import_history'
  captured_at timestamptz
  evidence jsonb                          -- prima mesagerie inbound, dovada
```

### Update tabele existente

- `subscription_plans.features` — adaugă `whatsapp_integration: boolean`
- `activity_log` — nou type literal: `whatsapp_message_sent`, `whatsapp_message_received` (INV-41 compat; mesajele WA apar în Activity feed pe customer detail)

### RLS — policy sketches

```sql
-- whatsapp_messages: agent vede doar conversații la care are acces
CREATE POLICY "agent_read_messages" ON whatsapp_messages FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM whatsapp_conversations c
    JOIN whatsapp_phone_numbers pn ON pn.id = c.phone_number_id
    LEFT JOIN whatsapp_agent_number_access a ON a.phone_number_id = pn.id AND a.agent_id = auth.uid()
    WHERE c.id = whatsapp_messages.conversation_id
      AND c.deleted_at IS NULL
      AND (
        -- admin dealership
        EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid()
                AND p.dealership_id = (SELECT dealership_id FROM whatsapp_accounts WHERE id = pn.account_id)
                AND p.role IN ('owner','admin'))
        -- agent cu acces explicit
        OR a.agent_id IS NOT NULL
        -- agent dedicated pe număr
        OR pn.default_assigned_agent_id = auth.uid()
      )
  )
);

-- scriere: doar edge functions (service role bypass); UI nu inserează direct
```

Policies analoage pentru `whatsapp_conversations`, `whatsapp_reactions`-ca-messages, `whatsapp_audit_log` (scope la dealership). `whatsapp_accounts` + `whatsapp_phone_numbers` + `whatsapp_templates` — read pentru toți membrii dealership-ului; write doar admin.

---

## 6. Onboarding flow (Coexistence Embedded Signup)

**Path:** `/settings/whatsapp` (admin only, subscription-gated)

1. Admin click „Conectează număr WhatsApp"
2. Popup Meta Embedded Signup JS SDK
3. Admin alege Coexistence („Keep using WhatsApp Business App")
4. Meta returnează `code` + `phone_number_id` + `waba_id`
5. Edge fn `whatsapp-embedded-signup`:
   - Schimbă `code` pe access token permanent
   - Encrypt via Supabase Vault → insert în `whatsapp_accounts` + `whatsapp_phone_numbers`
   - Subscribe webhook: `messages`, `message_template_status_update`, `account_alerts`, `message_echoes`
   - Fetch initial `messaging_tier` + `messaging_limit`
6. Meta trimite history webhooks (ultimele 180 zile) → `whatsapp-webhook-meta` populează DB
7. Admin setează per număr: verified_name (pre-completat), assignment mode, default agent
8. Event în `whatsapp_audit_log` cu action='onboard'
9. Event în `whatsapp_optin_log` pentru fiecare conversație din history cu source='import_history'

**Offboarding:**
- **Soft-disconnect** (default): `whatsapp_accounts.status='disconnected'`, webhook subscription revoked; istoric rămâne read-only în UI cu banner. `can_send` blocat.
- **Full-purge** (admin + confirmare cu typed phone number): cascade delete conversații + mesaje + media Storage; păstrează `whatsapp_audit_log` pentru compliance.

---

## 7. UI / Pages

### `/mesaje` — refactorizat

```
┌─ Tabs ─────────────────────────────────────────────────────┐
│  Chat intern  |  WhatsApp                                 │
├───────────────────────────────────────────────────────────┤
│  Dacă tab=WhatsApp + agent >1 număr:                      │
│    PhoneNumberSwitcher dropdown                            │
│  Dacă account.status='token_expired':                     │
│    Banner roșu „Reconectează numărul" (admin only CTA)    │
├──────────────┬───────────────────────────────────────────┤
│ Listă conv.  │  Panou chat (WA-Web replica)              │
│ - Search     │  Header: avatar, nume, phone, 24h badge   │
│ - Unread     │  Mesaje, reply-to, reactions display      │
│ - Preview    │  Input: text + attach + template          │
│ - Keyset     │  Assignment dropdown, link customer       │
└──────────────┴───────────────────────────────────────────┘
```

### Componente noi

```
src/pages/messages/
  MessagesPage.tsx                     (refactor: toggle)
  WhatsAppInbox.tsx

src/components/whatsapp/
  ConversationList.tsx
  ConversationListItem.tsx
  WhatsAppChatPanel.tsx
  WhatsAppMessageBubble.tsx
  WhatsAppMessageInput.tsx
  TemplatePicker.tsx
  ServiceWindowBadge.tsx
  MediaPreview.tsx
  AssignmentDropdown.tsx
  PhoneNumberSwitcher.tsx
  CustomerLinkBadge.tsx
  ReconnectBanner.tsx
  MessagingQuotaBadge.tsx              (admin only)
  OnboardingFlow.tsx                   (settings)
  DisconnectNumberDialog.tsx

src/pages/settings/whatsapp/
  WhatsAppSettingsPage.tsx             (listă numere + conecteaza)
  WhatsAppNumberDetailPage.tsx         (per-număr: agenți, assignment, offboarding)
                                       ← folosește pattern Customer gold-standard
                                         (useDetailPageTabs + DetailPageHeader)
```

### Hooks

```
src/hooks/whatsapp/
  useWhatsAppAccounts.ts
  useWhatsAppNumbers.ts
  useWhatsAppConversations.ts          (useInfiniteQuery, keyset cursor)
  useWhatsAppMessages.ts               (realtime via Postgres Changes)
  useWhatsAppMessageMutations.ts       (send + react + assign — unificat,
                                        dual-shape cache: flat + InfiniteData,
                                        per pattern useCustomerMutations)
  useWhatsAppTemplates.ts
  useWhatsAppUnread.ts
  useWhatsAppAudit.ts
```

Unread count: **derived**, nu counter-column. Calcul: `COUNT(*) WHERE direction='in' AND read_in_crm_at IS NULL` per conversație. Vizibil în listă prin subquery agregat. Actualizat realtime prin Postgres Changes.

Realtime: Postgres Changes pe `whatsapp_messages` filtrat pe `conversation_id` activ + pe listă (limita Supabase ~200 concurrent subscribers/dealership — switch la Broadcast channels dacă depășim).

**UI Copy — tot Romanian. Failure states:**
- „Template neaprobat de Meta"
- „Fereastra de 24h a expirat — trimite un template"
- „Număr deconectat — contactează admin"
- „Limită mesaje atinsă pentru azi (tier curent: 1000/zi)"
- „Rată de trimitere depășită — reîncearcă în 5s"

---

## 8. Message flows

### Inbound (webhook)

```
Meta POST
  → edge fn whatsapp-webhook-meta
  → verify X-Hub-Signature-256
  → INSERT INTO whatsapp_webhook_events (event_id, ...) ON CONFLICT DO NOTHING
    RETURNING event_id
  → dacă DO NOTHING (deja procesat) → return 200 (idempotent)
  → BEGIN TRANSACTION
      SELECT ... FOR UPDATE pe conversation
      upsert conversation (match customer_id prin E.164)
      insert whatsapp_messages cu status_rank + status
      update window_expires_at = now() + 24h
      update last_message_at, last_message_preview
      insert whatsapp_optin_log cu source='inbound_first_message' dacă primul mesaj
      insert activity_log cu type='whatsapp_message_received' (dacă customer_id)
    COMMIT
  → if media: enqueue whatsapp-media-cache (async, non-blocking)
  → dacă status update pe mesaj existent:
      UPDATE whatsapp_messages SET status=$1, status_rank=$2, ...
      WHERE external_id=$3 AND status_rank < $2  ← monotonic guard
  → UPDATE whatsapp_webhook_events SET processed_at=now()
  → dacă excepție: INSERT INTO whatsapp_webhook_dlq
```

### Outbound (send)

```
UI submit
  → useWhatsAppMessageMutations.send
  → optimistic insert pe cache (dual-shape: flat + InfiniteData)
    message cu id=temp_uuid, status='pending', status_rank=0
  → INSERT whatsapp_messages (status='pending', retry_count=0) în DB
  → dispatcher cron (rulează 1/s):
      SELECT pending + due-for-retry LIMIT rate_budget
      pentru fiecare:
        verify agent ∈ whatsapp_agent_number_access cu can_send
        verify window_expires_at > now() (altfel — doar template)
        verify messaging_tier nu depășit
        POST la Meta Graph API v21.0+
        dacă success:
          UPDATE SET status='sent', status_rank=1, external_id, sent_at
          INSERT activity_log type='whatsapp_message_sent'
          INSERT whatsapp_audit_log action='send'
        dacă fail (5xx sau rate limit 429):
          UPDATE SET retry_count+1, next_retry_at=now()+backoff
          dacă retry_count>=5: status='failed', status_rank=4
        dacă fail (4xx business error e.g. template neaprobat):
          UPDATE SET status='failed', error_code, error_message
  → webhook status updates → delivered → read (monotonic)
```

### Service window enforcement

- Input `<Textarea>` disabled când `window_expires_at < now()`.
- `<TemplatePicker>` rămâne activ — doar approved templates selectabile.
- Badge countdown verde / ambient gri, actualizat la fiecare minut.

### Error taxonomy (Meta codes → Romanian)

| Meta code | User copy | Recovery |
|-----------|-----------|----------|
| 131026 | Destinatarul nu poate fi contactat | — |
| 131047 | Fereastra de 24h a expirat | „Trimite template" |
| 131051 | Tip mesaj nesuportat | — |
| 132000 | Număr de parametri greșit la template | „Verifică template" |
| 132001 | Template neaprobat | „Re-alege template" |
| 133xxx | Rate limit Meta | „Reîncearcă — se trimite automat" |
| 190 | Token expirat | (admin) „Reconectează număr" |

---

## 9. Multi-tenant + subscription gating

- `subscription_plans.features.whatsapp_integration: boolean`
- Hook `useFeatureAccess('whatsapp_integration')` ascunde toggle + redirectează rutele la upgrade page
- Admin `/settings/whatsapp/numbers/:id` (Customer gold-standard pattern): tabs Info + Agenți + Audit
- Per număr: toggle-uri agenți din dealership (matrix) pentru `whatsapp_agent_number_access`
- Agent vede numere via `whatsapp_agent_number_access` (shared) sau `default_assigned_agent_id` (dedicated)
- Admin vede toate numerele dealership-ului + quota badge (`messaging_tier`, used/limit)

---

## 10. Phases

### Faza 1 — Scaffold complet, fără Meta (realist 2-3 săptămâni)

- Migrări SQL: toate tabelele + RLS + indexuri + status_rank monotonic trigger
- UI complet (toate componentele, Romanian, aliniat la DESIGN-SYSTEM.md + clone invariants)
- Seed script `npm run seed:whatsapp` cu conversații fake + templates fake pentru dev
- Edge functions scafoldate cu adapter intern (webhook acceptă payload normalizat POST direct pentru testing; dispatcher rulează real pe DB)
- Subscription gating funcțional
- Admin UI pentru gestiune numere + assignment matrix + disconnect flow
- Activity log integration pe customer detail
- Audit log funcțional pentru send/assign/template use
- Tests: Vitest pe hooks + edge functions, Playwright pe flow-uri UI cu seed

### Faza 2 — Integrare Meta Cloud API reală (realist 3-6 săptămâni, gated pe App Review Meta)

- Implementare completă `whatsapp-webhook-meta` cu payload Meta (inclusiv history events Coexistence)
- Implementare `whatsapp-send` + `whatsapp-send-dispatcher` cu Meta Graph API v21.0+
- Embedded Signup JS SDK în OnboardingFlow
- `whatsapp-token-healthcheck` cron (daily)
- `whatsapp-template-sync` (webhook + cron)
- Media cache în Supabase Storage (private bucket + signed URLs)
- E2E test cu număr de test Meta (gratis)
- Verificare comportament Coexistence „agent reads on phone"

### Faza 3 — Polish + v2 features (separat)

- Reactions send (receive-only ship-at in v1)
- Interactive messages ad-hoc
- Web Push notifications cu Service Worker
- Search tsvector
- Codare efectivă adapter 360dialog (doar dacă Meta App Review eșuează 2x)

---

## 11. Testing strategy

- **Vitest (unit):** hooks, normalizator webhook, service-window logic, auto-link E.164, monotonic status_rank guard, idempotency check
- **Vitest (integration):** RLS (agent vs admin, dedicated vs shared), subscription gating, optimistic cache dual-shape (flat + InfiniteData — pattern useCustomerMutations)
- **Playwright (E2E):** toggle intern/whatsapp, select conversație, trimite text, attach imagine, template picker, assignment change, offboarding flow, onboarding mocked
- **Deno test (edge functions):** webhook parser cu payload-uri Meta fixture (incl. out-of-order delivery), DLQ on repeated failures
- **Regression:** 1090 tests existente + team-chat intern rămân verzi
- **Biome:** pe tot codul nou (nu ESLint)

---

## 12. Non-functional requirements

- **Performance:** liste paginate 50/page (keyset); media lazy-load; realtime subscribe doar la conversația activă
- **Security:** access token encrypted (Supabase Vault); webhook signature verificat; RLS pe toate tabelele; service role doar în edge functions; media bucket privat cu signed URLs
- **Compliance:** privacy policy updated pentru WA; opt-in log explicit; GDPR soft-delete pe conversații + cascade customer delete; export endpoint; retention media 2 ani default
- **Reliability:** webhook idempotency via `whatsapp_webhook_events` + monotonic `status_rank`; DLQ la excepții; retry cu backoff pe send (max 5 attempts); token healthcheck zilnic

---

## 13. Production concerns (aggregated)

1. **Webhook idempotency + ordering:** dedup via `whatsapp_webhook_events`, monotonic `status_rank`, `SELECT ... FOR UPDATE` pe conversation upsert.
2. **Token rotation:** `whatsapp-token-healthcheck` detectează 401, marchează `status='token_expired'`, admin primește banner + CTA „Reconectează".
3. **Template lifecycle:** subscribe `message_template_status_update`, sync cron, TemplatePicker filtrează `status='approved'`, send-time re-check + Romanian error mapping.
4. **Messaging tier limits:** `whatsapp_accounts.messaging_tier` + `messaging_limit`, dispatcher verifică înainte de send, admin vede quota badge.
5. **Agent rate limit (20 msg/sec):** `whatsapp-send-dispatcher` consumă token bucket; UI afișează „Se trimite..." optimistic.
6. **Media retention + RLS:** private bucket `whatsapp-media`, RLS oglindit pe `whatsapp_messages`, signed URLs prin edge fn, retention config per dealership.
7. **GDPR / soft-delete:** `deleted_at` pe conversații, cascade la delete customer, export endpoint JSON.
8. **Optimistic cache dual-shape:** `useWhatsAppMessageMutations` handle-uiește flat + InfiniteData (pattern `useCustomerMutations`).
9. **Unread count:** derived prin `COUNT(*) WHERE read_in_crm_at IS NULL` — zero drift.
10. **Audit log:** `whatsapp_audit_log` la fiecare send / assign / template use / onboard / disconnect / token rotation.
11. **Coexistence read-on-phone:** verificat în Fază 2; dacă Meta nu emite `read` webhook, CRM marchează read doar la deschidere în UI (known limitation).

---

## 14. Dependințe operaționale (user responsibility)

1. Azi — Meta for Developers App (Business) → număr de test + temporary token
2. Azi — Meta Business Manager → Business Portfolio Primkron
3. Start acum — Business Verification (1-4 săptămâni)
4. Paralel — număr dedicat pentru WABA production
5. După verificare — Display Name approval (1-3 zile) + System User permanent token (`whatsapp_business_messaging` + `whatsapp_business_management`)
6. App Review Meta pentru Tech Provider + Embedded Signup (realist **3-6 săptămâni**, uneori prima rundă respinsă)

Fallback mental: dacă Meta respinge 2x, implementăm adapter 360dialog (Plan B scris în Faza 3).

---

## 15. Success criteria

- Agent primește și răspunde mesaje WhatsApp din `/mesaje` fără să deschidă aplicația
- Agent folosește în continuare aplicația WA Business pe telefon (Coexistence)
- Admin conectează un număr nou prin Embedded Signup în < 5 minute
- Conversațiile se linkuiesc automat la `customers` prin E.164
- Mesaje WA apar în `activity_log` pe customer detail (INV-41)
- Subscription gate funcțional
- Zero regresii pe team-chat intern (1090 tests + noi — toate verzi)
- `npx tsc --noEmit` zero errors; Vitest run verde; Playwright verde per modul
- Webhook idempotent sub Meta retry load
- Token expiry detectat < 24h + banner admin
- Media serite prin signed URL, niciodată public
- Audit log complet pentru toate acțiunile agent

---

## 16. Decisions resolved (anterior în „Open questions")

- **Token rotation:** daily cron + admin banner (production concern #2)
- **Web Push:** amânat v2 — v1 = tab-title blink + sound
- **Search:** ILIKE v1, tsvector v2
- **Templates sync:** on-onboarding initial fetch + webhook subscription `message_template_status_update` + manual „Refresh" în UI + daily cron fallback
