# WhatsApp Integration — Design Spec

**Data:** 2026-04-24
**Status:** Approved (brainstorm)
**Target:** `/mesaje` cu toggle între chat intern (existent) și WhatsApp Business (nou)

---

## 1. Problem statement

Dealership-urile comunică majoritar cu clienții pe WhatsApp. Azi aceste conversații trăiesc pe telefoanele agenților, invizibile pentru CRM, fără istoric, fără assignment, fără visibility managerial. Vrem un inbox WhatsApp integrat care:

- Înlocuiește decizia veche „No WhatsApp" (decisions log, rejection #1) — se reversează conștient acum.
- Permite dealership-urilor să conecteze unul sau mai multe numere WA Business prin produsul nostru.
- Arată o interfață inspirată de WhatsApp Web, reconstruită în React.
- Păstrează funcționalitatea aplicației WhatsApp Business de pe telefonul agentului (via Coexistence).
- Se activează doar pe planurile de abonament care includ feature-ul.

---

## 2. Scope

### In v1

- Toggle pe `/mesaje` între „Chat intern" (existent) și „WhatsApp"
- Listă conversații WA: search, unread badge, ultimul mesaj preview, timestamp, avatar
- Panou chat: bule, date separators (Astăzi/Ieri/data), reply-to vizual, bifele sent/delivered/read
- Trimite: text, imagini, video, documente, audio, locații, contacte (vCard)
- Primește: toate de mai sus + stickere
- Reactions (GA în Cloud API)
- Interactive buttons pe template-uri (quick reply + CTA URL)
- Template picker cu categoriile Marketing / Utility / Authentication
- Indicator vizibil al ferestrei de 24h („Răspuns liber 23h 45m" / „Doar template")
- Auto-link la `customers` după numărul de telefon; one-click „Creează client nou" dacă lipsește
- Assignment per conversație: shared pool sau dedicated agent (setabil per număr)
- Notificări push browser la mesaj nou când pagina e închisă/background
- Căutare full-text în conversații
- Subscription gate: toggle + rute apar doar pe planurile cu feature activ
- Onboarding Coexistence Embedded Signup

### Out (explicit, pentru claritate)

- Grupuri WhatsApp — limitare Coexistence, nu sincronizate; zero business case dealership
- Voice / video calls — Calls API limitat
- Status / Stories — nu există în API
- WhatsApp Payments
- Last seen / online indicator (nu în API)
- Typing indicator end-to-end cu clienții (nu în API)
- View-once / disappearing messages
- Import istoric mai vechi de 180 zile (limitare Meta)
- Multi-provider activ simultan pe un număr
- Auto-responder / chatbot AI (v2/v3)
- Numere din Nigeria / Africa de Sud (regional limits Meta)

---

## 3. Key technical finding — Coexistence

Meta a lansat în 2025 **Coexistence** prin Embedded Signup, care sparge regula veche „app XOR API":

- Un număr poate rula **simultan** pe WhatsApp Business App (telefon) **și** pe Cloud API.
- La prima conectare, Meta sincronizează **ultimele 180 zile de conversații 1:1 + contactele** în Cloud API → vin prin webhook events.
- După onboarding, mesajele se oglindesc bidirectional: client scrie → apare în CRM și în app; agent răspunde din CRM → apare și în app; agent răspunde de pe telefon → apare și în CRM.

**Caveats:**
- WA Business App v2.24.17+ obligatoriu pe telefon.
- Throughput fix 20 msg/sec per număr.
- Grupurile **nu** se sincronizează.
- Necesită flow-ul Embedded Signup oficial (nu migration manual).
- Coexistence disponibil doar via Cloud API direct (Meta), nu garantat via BSP-uri.

Consecință: agentul nu pierde WhatsApp de pe telefon. Elimină obiecția UX majoră anticipată inițial. Arhitectura produsului exact același.

---

## 4. Architecture — 3 straturi provider-agnostic

```
┌─ UI (React + Tailwind + shadcn)       WhatsApp-Web replica
│
├─ Adapter intern normalizat             Shape-ul intern de mesaj/conversație/media
│   ↕ (nu cunoaște Meta vs 360dialog)
│
├─ Edge Functions (Supabase Deno)
│   ├─ whatsapp-webhook-meta             Payload Meta → normalizat → DB
│   ├─ whatsapp-send                     Normalizat → Meta Graph API
│   ├─ whatsapp-media-cache              Download media (expiră 5min) → Supabase Storage
│   └─ whatsapp-embedded-signup          OAuth dance pt onboarding Coexistence
│
└─ Postgres (Supabase) + Storage
```

**Provider swap:** la 360dialog se înlocuiesc doar `whatsapp-webhook-meta` + `whatsapp-send`. UI + DB intacte.

---

## 5. Data model

### Noi tabele

```sql
whatsapp_accounts
  id uuid PK
  dealership_id uuid FK dealerships
  waba_id text                            -- WhatsApp Business Account ID (Meta)
  business_account_name text
  provider text CHECK (provider IN ('meta_cloud','360dialog'))
  access_token_encrypted text
  encryption_key_id text                  -- referință la secret rotație
  onboarded_at timestamptz
  coexistence_enabled boolean DEFAULT true
  status text                             -- active | suspended | revoked
  created_at, updated_at
  UNIQUE (waba_id)

whatsapp_phone_numbers
  id uuid PK
  account_id uuid FK whatsapp_accounts
  phone_number_id text                    -- Meta phone number ID
  display_phone_number text               -- E.164
  friendly_name text                      -- „Vânzări Cluj"
  verified_name text                      -- aprobat Meta
  assignment_mode text CHECK IN ('shared','dedicated')
  default_assigned_agent_id uuid nullable FK profiles
  created_at, updated_at
  UNIQUE (phone_number_id)

whatsapp_conversations
  id uuid PK
  phone_number_id uuid FK whatsapp_phone_numbers
  customer_phone_e164 text
  customer_id uuid nullable FK customers  -- auto-link after match
  assigned_agent_id uuid nullable FK profiles
  status text CHECK IN ('open','closed','archived')
  last_message_at timestamptz
  last_message_preview text
  unread_count int DEFAULT 0
  window_expires_at timestamptz           -- 24h service window
  created_at, updated_at
  UNIQUE (phone_number_id, customer_phone_e164)

whatsapp_messages
  id uuid PK
  conversation_id uuid FK whatsapp_conversations
  external_id text                        -- Meta message ID
  direction text CHECK IN ('in','out')
  type text CHECK IN (
    'text','image','video','audio','document','location',
    'contacts','sticker','reaction','template','interactive'
  )
  body_text text nullable
  media_id text nullable                  -- Meta media ID
  media_mime text nullable
  media_sha256 text nullable
  storage_path text nullable              -- Supabase Storage path după cache
  reply_to_external_id text nullable
  template_name text nullable
  template_language text nullable
  interactive_payload jsonb nullable      -- buttons, lists
  status text CHECK IN ('pending','sent','delivered','read','failed')
  error_code text nullable
  error_message text nullable
  sent_at, delivered_at, read_at, timestamp timestamptz
  sender_agent_id uuid nullable FK profiles  -- outbound: cine a trimis
  raw_payload jsonb                       -- forensics
  created_at
  UNIQUE (external_id) WHERE external_id IS NOT NULL

whatsapp_templates
  id uuid PK
  account_id uuid FK whatsapp_accounts
  name text
  language text
  category text CHECK IN ('marketing','utility','authentication')
  status text                             -- approved, pending, rejected
  body text
  header_type text nullable               -- text, image, video, document, location
  buttons jsonb
  variables_count int
  synced_at timestamptz
  UNIQUE (account_id, name, language)

whatsapp_reactions
  id uuid PK
  message_id uuid FK whatsapp_messages
  emoji text
  reactor text CHECK IN ('customer','agent')
  reactor_agent_id uuid nullable FK profiles
  reacted_at timestamptz

whatsapp_agent_number_access
  agent_id uuid FK profiles
  phone_number_id uuid FK whatsapp_phone_numbers
  can_send boolean DEFAULT true
  can_assign boolean DEFAULT false
  added_at timestamptz
  PRIMARY KEY (agent_id, phone_number_id)
```

### Update tabele existente

- `subscription_plans.features` → adaugă key `whatsapp_integration: boolean`
- `profiles` — fără schimbări; rolul existent decide admin vs agent

### RLS (principii)

- `whatsapp_accounts`, `whatsapp_phone_numbers`, `whatsapp_templates` — vizibile membrilor dealership-ului; scriere doar admin
- `whatsapp_conversations`, `whatsapp_messages`, `whatsapp_reactions` — cascada prin `conversation_id → phone_number_id`. Agent vede doar numerele la care are acces în `whatsapp_agent_number_access` sau unde e `default_assigned_agent_id`. Admin dealership vede tot
- Edge functions folosesc service role pentru webhook writes

---

## 6. Onboarding flow (Coexistence Embedded Signup)

**Path:** `/settings/whatsapp` (admin only, subscription-gated)

1. Admin click „Conectează număr WhatsApp"
2. Popup Meta Embedded Signup JS SDK se deschide
3. Admin alege opțiunea Coexistence („Keep using WhatsApp Business App")
4. Meta returnează `code` + `phone_number_id` + `waba_id`
5. Edge function `whatsapp-embedded-signup` schimbă `code` pe access token permanent → encrypt via Supabase Vault → insert în `whatsapp_accounts` + `whatsapp_phone_numbers`
6. Configurează webhook subscription la Meta (URL-ul edge function-ului nostru)
7. Meta trimite history webhooks (ultimele 180 zile) → `whatsapp-webhook-meta` populează `whatsapp_conversations` + `whatsapp_messages`
8. Admin setează per număr: friendly name, assignment mode (shared / dedicated), default agent

---

## 7. UI / Pages

### `/mesaje` — pagina existentă, refactorizată

```
┌─ Tabs ─────────────────────────────────────────────────────┐
│  Chat intern  |  WhatsApp                                 │
├───────────────────────────────────────────────────────────┤
│  dacă tab=WhatsApp și agent are acces la >1 număr:        │
│    PhoneNumberSwitcher dropdown                            │
├──────────────┬───────────────────────────────────────────┤
│ Listă conv.  │  Panou chat (WhatsApp-Web replica)         │
│ - Search     │  Header: avatar, nume, phone, 24h badge    │
│ - Unread     │  Mesaje cu bule, date separators           │
│ - Preview    │  Reply-to, reactions, media preview        │
│ - Timestamp  │  Input: text + attach + emoji + template   │
│              │  Assignment dropdown                       │
│              │  „Vezi client" → link la /clienti/:id      │
└──────────────┴───────────────────────────────────────────┘
```

### Componente noi

```
src/pages/messages/
  MessagesPage.tsx                     (refactor: toggle intern/whatsapp)
  WhatsAppInbox.tsx                    (container tab WA)

src/components/whatsapp/
  ConversationList.tsx
  ConversationListItem.tsx
  WhatsAppChatPanel.tsx
  WhatsAppMessageBubble.tsx
  WhatsAppMessageInput.tsx
  TemplatePicker.tsx
  ServiceWindowBadge.tsx
  MediaPreview.tsx                     (image/video/doc/audio)
  ReactionPicker.tsx
  AssignmentDropdown.tsx
  PhoneNumberSwitcher.tsx
  CustomerLinkBadge.tsx
  OnboardingFlow.tsx                   (pe /settings/whatsapp)
```

### Hooks

```
src/hooks/whatsapp/
  useWhatsAppAccounts.ts
  useWhatsAppNumbers.ts
  useWhatsAppConversations.ts          (paginated)
  useWhatsAppMessages.ts               (realtime via Postgres Changes)
  useWhatsAppSendMessage.ts            (optimistic)
  useWhatsAppTemplates.ts
  useWhatsAppUnread.ts
```

Realtime: Supabase Postgres Changes pe `whatsapp_messages` filtrat pe `conversation_id` activ. Unread counter live.

---

## 8. Message flows

### Inbound

```
Meta webhook POST
  → edge fn whatsapp-webhook-meta
  → verify X-Hub-Signature-256
  → parse payload
  → upsert whatsapp_conversations
      - match customer_id prin E.164 match cu customers.phone
      - update last_message_at, last_message_preview, unread_count++
      - update window_expires_at = now() + 24h (service window)
  → insert whatsapp_messages (status='delivered' sau 'read' după timestamp)
  → if media: enqueue whatsapp-media-cache (async)
  → broadcast via Postgres Changes → UI realtime
  → if agent offline: push notification (browser PushSubscription)
```

### Outbound

```
UI submit
  → useWhatsAppSendMessage
  → optimistic insert whatsapp_messages (status='pending', sender_agent_id=current)
  → edge fn whatsapp-send
      - verify agent ∈ whatsapp_agent_number_access(phone_number_id) cu can_send
      - if outside 24h window: require template (reject text liber)
      - POST /v21.0/{phone_number_id}/messages
      - update status='sent', external_id=response.message_id
  → webhook statuses: delivered → read → update bifele în UI
```

### Service window

- UI read-only pe input text dacă `window_expires_at < now()`
- Doar TemplatePicker activ → trimite template-uri approved
- Badge vizibil: „Răspuns liber 23h 45m" (countdown verde) / „Doar template" (ambient gri)

---

## 9. Multi-tenant + subscription gating

- `subscription_plans.features.whatsapp_integration: boolean`
- Hook `useFeatureAccess('whatsapp_integration')` → `false` ascunde toggle + redirectează ruta la upgrade page
- Admin UI `/settings/whatsapp/numbers/:id`: listă agenți dealership cu toggle-uri pentru `whatsapp_agent_number_access`
- Agenți văd numere din `whatsapp_agent_number_access` (shared) sau unde sunt `default_assigned_agent_id` (dedicated)
- Admin vede toate numerele dealership-ului

---

## 10. Phases

### Faza 1 — Scaffold complet, fără Meta (2-3 săptămâni)

- Migrări SQL cu toate tabelele + RLS + indexuri
- UI complet (lista, panou, inputs, toate componentele)
- Seed script `npm run seed:whatsapp` cu conversații fake pentru dev
- Edge functions scafoldate cu adapter intern (webhook acceptă payload normalizat POST-at din Postman/curl pentru testing)
- Subscription gating funcțional
- Admin UI pentru gestiune numere + assignment
- Tests: Vitest pe hooks + edge functions, Playwright pe flow-urile UI cu seed

### Faza 2 — Integrare Meta Cloud API reală (1-2 săptămâni, gated pe App Review Meta)

- Implementare `whatsapp-webhook-meta` cu parsarea completă a payload-urilor Meta (inclusiv history events pentru Coexistence)
- Implementare `whatsapp-send` cu Meta Graph API v21.0+
- Embedded Signup JS SDK în OnboardingFlow
- Coexistence history sync processing → populare conversații + mesaje din ultimele 180 zile
- Media cache în Supabase Storage (`whatsapp-media-cache` edge fn)
- E2E test cu numărul de test Meta (gratis, via Meta for Developers)

### Faza 3 — Polish + features (opțional, după stabilizare)

- Reactions end-to-end (receive + send)
- Interactive buttons pe template messages
- Push notifications browser cu Service Worker
- Search full-text (Postgres `tsvector` pe `whatsapp_messages.body_text`)
- Stub adapter 360dialog (pentru fallback future)

---

## 11. Testing strategy

- **Vitest (unit):** hooks (`useWhatsAppConversations`, `useWhatsAppSendMessage`), normalizator webhook, service-window logic, auto-link matching (E.164)
- **Vitest (integration):** RLS pentru agenți (cannot see other agents' dedicated conversations), subscription gating
- **Playwright (E2E):** toggle intern/whatsapp, selectare conversație, trimite text, atașează imagine, template picker, assignment change, onboarding mocked
- **Deno test (edge functions):** webhook parser cu payload-uri Meta reale (fixture files în `supabase/functions/whatsapp-webhook-meta/__fixtures__/`)
- **Regression:** team-chat intern existent rămâne verde (1090 tests din baseline, plus noi)

---

## 12. Non-functional requirements

- **Performance:** liste paginate 50/page; media lazy-load; realtime subscribe doar la conversația activă
- **Security:** access token encrypted în DB cu Supabase Vault; webhook signature verified; RLS la toate tabelele; service role doar în edge functions
- **Compliance:** privacy policy updated cu prelucrare WA; template-uri respectă categoriile Meta; opt-in implicit prin client care scrie primul
- **Reliability:** dead letter queue pe webhook processing failures; retry cu backoff pe send; status=failed + error_code la ce nu trece

---

## 13. Dependințe operaționale (user responsibility)

Paralel cu dev-ul faza 1, user parcurge onboarding Meta:

1. Azi — 15 min — Meta for Developers App: Create App Business → add product WhatsApp → obține număr de test + temporary token. Deblochează integrare reală end-to-end.
2. Azi — 10 min — Meta Business Manager: Business Portfolio Primkron cu CUI, nume legal, adresă.
3. Pornit acum — Business Verification (1-4 săptămâni): Certificat ONRC + utility bill/extras bancar cu adresă.
4. Paralel — număr dedicat pentru WABA production (SIM separat sau virtual; NU personal).
5. După verificare — Display Name approval (1-3 zile) + System User permanent token cu scopes `whatsapp_business_messaging` + `whatsapp_business_management`.
6. App Review Meta pentru Tech Provider + Embedded Signup permissions (3-14 zile lucrătoare, extensii până 4-6 săptămâni).

Paralel — fallback mental: dacă Meta rejects de 2-3x, adapter 360dialog ca plan B.

---

## 14. Open questions for future phases

- Cum gestionăm rotația access token-urilor (expiră la ~60 zile pentru non-system-user)?
- Push notifications: implementăm Web Push (VAPID) sau ne bazăm pe tab-title blink + sound?
- Search: simple ILIKE inițial sau `tsvector` de la start?
- Templates: sync automat la onboarding sau on-demand din UI?

---

## 15. Success criteria

- Agent poate primi și răspunde la mesaje WhatsApp din `/mesaje` fără să deschidă aplicația de pe telefon
- Agent poate folosi în continuare aplicația WA Business de pe telefon (Coexistence)
- Admin poate conecta un număr nou prin Embedded Signup în < 5 minute
- Conversațiile noi se link-uiesc automat la `customers` record-uri existente prin phone match
- Subscription gate funcționează: agenți fără feature nu văd toggle
- Zero regression pe team-chat intern existent
- `npx tsc --noEmit` zero errors, `npx vitest run` verde, Playwright verde per modul
