# Admin Dealer-Detail Rework — Design Spec

**Date:** 2026-05-30
**Status:** Design — awaiting user review before plan
**Sub-project:** B+C of the "admin round-2" effort (the first to build). Other sub-projects
(A list-parity, D dashboard-reports, E settings-cleanup) are specced separately, later.
**Approach:** reuse the already-migrated `DetailPageLayout` L-frame + the shared `FieldGrid`
and `MultiSelectPopover` primitives. Frontend-heavy, with a few targeted backend additions.

---

## 1. Goal

Bring `admin.primkron.ro/administrare/dealeri/:id` to the CRM gold standard and make it the
single, complete view of a dealership: rich profile, per-dealer entitlements (features /
documents / integrations) managed with one consistent toggle model, storage detail, plan &
billing with grace awareness, premium referral, polished onboarding, and a dedicated team-member
detail page. Relocates the standalone **Funcționalități** page into the dealer-detail **Module**
tab (sub-project C) and retires it.

## 2. Reference facts (verified)

- `admin_dealer_detail` RPC envelope (`20260528140000_…`) already returns: full `dealership` row,
  full `owner_profile`, `subscription` (`status, plan_code, current_period_end, trial_ends_at,
  current_period_start, activated_at, cancelled_at, cancel_reason, stripe_*`), `counts`
  (users/cars/customers/sales), `recent_activity` (5), `team_members`
  (`id, full_name, email, phone, avatar_url, position, is_active, last_login, created_at, role`),
  `module_stats`, `storage_usage` (per-bucket **counts** + one `bytes_used` total),
  `integrations` (`anaf`/`stripe`/`email`), `referral`, `onboarding` (7 booleans).
- **Gaps requiring backend additions:** per-bucket **bytes** (only a total exists),
  `dealership_settings.logo_url` (not in envelope), a `admin_member_detail` RPC (admins can't read
  another user's `login_history`), and a per-dealer document-type enablement table (doesn't exist).
- **Grace period exists**: derived as `current_period_end + 7 days`, full access (see
  `useSubscriptionStatus.ts`). Computable from the envelope's `subscription`.
- **"Last payment" is not a column** (Stripe-only) — use `current_period_start` as
  "ultima reînnoire".
- Shared primitives: `FieldGrid` + `FieldDef` (`@/components/customers/FieldGrid`),
  `MultiSelectPopover` (`@/components/ui/multi-select-popover`) — import directly, no extraction.

## 3. The unified entitlement model (NEW — applies to Module, Documente, Integrări)

An entitlement (a feature, a document type, an integration) for a dealer is **plan grant ∪
per-dealer admin grant**:

| Source | UI | Toggle behavior |
|---|---|---|
| **Included by plan** (in `subscription_plans.features` for the dealer's plan) | "Inclus în plan" — **locked ON**, non-interactive | Cannot be disabled. No override row is created. |
| **Granted per-dealer** (`dealership_features.enabled = true`, item NOT in plan) | interactive toggle, ON | Turning OFF **deletes** the override row (reverts to off). |
| **Available, not granted** (not in plan, no override) | interactive toggle, OFF | Turning ON creates the override (`enabled=true`). |

**Removed capability:** the current Funcționalități UI's "Blocat manual" (override that *disables*
a plan feature) is **dropped** — admins cannot turn off anything the plan includes. The DB column
`dealership_features.enabled` can still hold `false`, but the UI never writes it and treats any
existing `enabled=false` row on a plan-included item as a no-op (plan wins). `useToggleFeature`
(`useAdminData.ts`) is simplified: it only ever upserts `enabled=true` (grant) or deletes the row
(revoke a non-plan grant); it never writes `enabled=false`.

This model is the single source of truth for the Module tab (features), and is applied — with the
same plan-locked-on / grant-extra-only rule — to Documente (document types) and Integrări (ANAF).

## 4. Cross-cutting conventions (every tab)

- **Sticky header → dealership name + building icon only.** Drop CUI, plan badge, active badge.
  (The `DetailPageHeader` `identity` becomes just the icon + `h1`.)
- **Card-title icons:** every tab's primary card title carries its sidebar icon (the icon used in
  the L-frame nav — `FieldGrid` `icon` prop, or the card header `icon`). The Onboarding card is the
  reference (icon + title).
- **FieldGrid for all info:** label-on-top / value-below / no label icon / row hover / copy-icon +
  sonner toaster, grouped in collapsible `bare` sections inside one outer card
  (`rounded-xl border bg-card p-5`, header `flex items-center justify-between mb-4 h-8`) — mirrors
  `CustomerIdentityCard`.
- **Grace computation helper:** a small `deriveSubscriptionDisplay(subscription)` util in the
  dealer-detail folder computes `{ daysRemaining, isInGrace, graceDaysRemaining, graceEndsAt }`
  from `current_period_end` (+7d), reusing the logic shape of `useSubscriptionStatus.ts` (do NOT
  import that hook — it's keyed to the logged-in user's own subscription).

## 5. Per-tab specs

### 5.1 Info (merge of Overview + IDs) — 10 tabs total now
One comprehensive tab (sidebar label "Prezentare" / id `overview`), mirroring the Customer Info
tab. Top: the KPI counts strip (users/cars/customers/sales — already in the KPI region from the
prior slice). Then one card with `FieldGrid bare collapsible` sections:
- **COMPANIE:** company_name, cui, reg_commerce, email, phone (copyable).
- **CONTACT / ADRESĂ:** address, city, county, country, postal_code.
- **FISCAL & BANCAR:** vat_payer (Da/Nu), iban (copy), bank_name, bank_branch.
- **BRANDING:** logo (thumbnail if `logo_url` present — requires envelope addition §7).
- **ONBOARDING:** compact "X / 7 pași" + per-step ✓/○ (mirrors OnboardingTab, condensed) — or a
  link to the Onboarding tab; show completed_at.
- **SISTEM:** dealership ID (copy), owner (name + email + last login), created_at, status,
  is_active.
The old standalone `ids` tab id is removed; `useDetailPageTabs` VALID_TABS drops `ids`.

### 5.2 Module (relocated Funcționalități — sub-project C)
Primary section: **Funcționalități** — the module features rendered with the §3 entitlement model
(reuse the plan-set resolver + `cellState` logic from the retired `AdminFeatures.tsx`, simplified
to plan-locked / grant / available — no block). Each feature: label + state (Inclus în plan locked
ON / toggle). Uses `useToggleFeature` (simplified) + `useSubscriptionPlans` + the dealer's
`current_plan_code`.
Secondary section: **Înregistrări per modul** — the existing count grid, redesigned (drop the
"0 module activate" badge and the footer note pointing to /funcționalități, since features now live
here). Card-title icon.
**Sub-project C cleanup:** delete `src/pages/admin/AdminFeatures.tsx`, remove its route
(`/administrare/functionalitati`) from `AdminRoutes.tsx`, and remove the "Funcționalități" sidebar
entry from `AdminSidebar.tsx`. Keep `useToggleFeature`/`useSubscriptionPlans` (now consumed by the
Module tab). Remove the "Feature nou" creation button entirely (feature definitions are
migration-managed).

### 5.3 Storage
Per-bucket rows: **count + size + location (bucket name)**. Requires envelope `storage_usage` to
return `{ bucket: { count, bytes } }` per bucket + `total_bytes` (§7). Keep the soft-reference
progress bar but **fix the font** — the % uses `font-mono` (ugly); change to
`font-semibold tabular-nums` (matches the better reference). **Remove** the explainer paragraph
("Bytes calculat prin scanare storage.objects…"). Card-title icon.

### 5.4 Integrări (ANAF SPV only)
Drop the Stripe + Resend cards (SaaS-level, not the dealer's integrations). Show a clean table/row
for **ANAF SPV** with no status badges:
- **Entitlement** (per §3): ANAF availability is gated by the `module.integrations` feature —
  plan-included → locked ON; else admin grant-only toggle.
- **Connection status** (read-only, dealer-owned): connected (`spv_token` present) / test vs prod
  mode / last sync / token expiry — presented as plain text rows, not badges.
Admin does not set the dealer's ANAF credentials. Card-title icon.

### 5.5 Documente (per-dealer document types + deferred custom-request card)
A table of document types for this dealer, with the §3 model:
- **Standard global types** (`document_types.dealership_id IS NULL`, active) available with the
  Documente module → **locked ON** ("Standard").
- **Per-dealer grant:** a NEW table `dealership_document_type_settings(dealership_id,
  document_type_id, enabled, …)` (§7) lets admin **enable additional** types for a dealer
  (enable-only; standard types can't be disabled). The dealer's own custom types
  (`dealership_id = :id`) are listed and toggleable.
- **Deferred:** a second card listing per-dealer **custom-document-requests** as a 1:1 table
  (click → dedicated request page) — built only AFTER the CRM-side request feature exists. Spec
  notes the slot; no implementation this round.
> ⚠️ Confirm at review: "what counts as plan-included for documents." This spec assumes standard
> global types ride with the Documente module; admin grants extras. If document types should map to
> finer plan tiers, adjust.

### 5.6 Plan & Billing
FieldGrid layout (not the current bespoke card):
- **Card title = subscription/plan name** (e.g. "Platinum"), not "Abonament curent".
- Fields (FieldGrid, copy where useful): **dealership ID** (copy), plan, status, **creat la**
  (`subscription.created_at` or dealership.created_at), **ultima reînnoire**
  (`current_period_start`), **expiră la** (`current_period_end`) **+ "(X zile rămase)"** computed,
  **stare grație** when expired-but-in-grace ("Expirat — încă N zile de grație"), trial end if
  trialing, cancelled_at + reason if cancelled, Stripe customer/subscription id (copy).
- **Actions:** Schimbă plan / Prelungește / Anulează (+ Activează/Reactivează as today) — **no
  icons**, arranged **3 per row** (grid), keep the existing dialogs/handlers
  (`useAdminChangePlan/Extend/Activate/Deactivate`). **Remove** the "Toate acțiunile se înregistrează
  în jurnalul de audit." sentence.
Card-title icon.

### 5.7 Referral (premium redesign)
Redesign the card to be cleaner / airier / more premium: prominent referral code with copy, usage
(N / max_uses) as a subtle progress element, "Invitat de" lineage, activate/pending stats as clean
stat cells. Data unchanged (envelope `referral`). **Sync already works** — the CRM dealer page
(`/setări/recomandă`) auto-generates the code and it flows into this tab via the envelope; no CRM
change needed for parity. (The redemption write-path — making counts move — is a separate cross-repo
project, OUT OF SCOPE here.) Card-title icon.

### 5.8 Onboarding (polish)
Keep the 7-step checklist; design polish: nicer step rows (done = filled check + muted strike or
green; pending = hollow), clearer progress bar, completed_at. Card-title icon (already present —
make it the convention reference).

### 5.9 Team → clickable members
Each member row in `TeamTab` becomes a link to the new member detail page (§6). Polish the row
(hover, chevron affordance). Keep "N activi din M total".

### 5.10 Activity
Unchanged (recent_activity list). Card-title icon for consistency.

## 6. Team-member detail page (NEW)

- **Route:** `/administrare/dealeri/:id/membri/:userId` (added to `AdminRoutes.tsx` under the
  `AdminLayout`).
- **Page:** uses `DetailPageLayout` (or a simpler single-card layout) with sticky header = member
  name + back to the dealer detail. FieldGrid sections:
  - **PROFIL:** full_name, first/last, email (copy), phone (copy), position, role(s), language.
  - **SISTEM:** user ID (copy), dealership, is_active, **data adăugării** (`created_at`),
    **last active** (`last_login`), created_by.
  - **ISTORIC LOGIN:** recent `login_history` rows (action, ip, user_agent, created_at).
  - **NO password / auth secrets.**
- **Backend:** NEW `admin_member_detail(p_user_id uuid)` RPC — `SECURITY DEFINER`, gated on
  `is_saas_admin(auth.uid())`, returns the profile + all `user_roles` + recent `login_history`
  (bypassing the own-rows-only RLS). Mirrors `admin_dealer_detail`. STABLE.

## 7. Backend additions (migrations + RPC)

1. **Extend `admin_dealer_detail` envelope:**
   - `storage_usage`: return per-bucket `{ count, bytes }` + `total_bytes` (scan
     `storage.objects.metadata->>'size'` grouped by bucket prefix).
   - add `dealership.logo_url` (JOIN `dealership_settings`) for the Branding section.
   - (optional) ANAF `token_type` for completeness.
2. **New `admin_member_detail(p_user_id)` RPC** (§6).
3. **New table `dealership_document_type_settings`** (`dealership_id`, `document_type_id`,
   `enabled bool`, `enabled_at`, `enabled_by`, unique `(dealership_id, document_type_id)`) +
   RLS (saas_admin manage; SELECT scoped) + a grant/revoke RPC or reuse a generic upsert. Powers
   the Documente per-dealer grants (§5.5).
4. **Simplify `useToggleFeature`** (§3): grant (`enabled=true` upsert) or revoke (delete row); never
   write `enabled=false`. Audit action `enable_feature` / `disable_feature` (= revoke) preserved.

All migrations via Supabase MCP (`apply_migration`). RPCs writing = VOLATILE; reads = STABLE;
`REVOKE … FROM anon`; filter by `is_saas_admin`. (Per `feedback_security_definer_rpc_lessons`.)

## 8. Slicing (for writing-plans)

- **D1 — Cross-cutting + Info merge:** sticky-header simplify, card-title-icon convention,
  Info tab (merge Overview+IDs via FieldGrid), grace util. (Frontend only; logo needs envelope add
  — include the envelope migration here.)
- **D2 — Module tab + Funcționalități relocation (C):** entitlement model + simplified
  `useToggleFeature`, Module tab toggles + counts, delete AdminFeatures page/route/sidebar entry.
- **D3 — Storage + Integrări:** envelope per-bucket bytes; Storage redesign + font fix; Integrări
  ANAF-only + entitlement + connection status.
- **D4 — Documente:** new `dealership_document_type_settings` table + RPC + Documente toggle table
  (deferred custom-request card slot noted).
- **D5 — Plan & Billing:** FieldGrid restructure + grace + 3-per-row no-icon actions + copy.
- **D6 — Referral + Onboarding polish.**
- **D7 — Team member detail page:** `admin_member_detail` RPC + route + page + TeamTab links.

Each slice: tsc + vitest (baseline 1257|1) + biome + browser-verify on isolated Chrome
(admin.localhost:8080), commit author `stanoiloren20@gmail.com`, push per slice on request.

## 9. Done criteria

- `npm run typecheck` 0 errors; `npx vitest run` green (≥1257 passed | 1 skipped); biome clean.
- Each tab browser-verified on isolated Chrome, zero console errors (bar the deferred `profiles`
  500 prod bug).
- Entitlement model verified: a plan-included feature shows locked-ON and cannot be disabled; a
  non-plan feature can be granted/revoked per dealer.
- Member detail page reachable from Team, shows full data (no password), 404s cleanly for an
  invalid user.
- GitNexus: admin index stale → tsc+tests downgrade; `detect_changes` before each commit.

## 10. Out of scope (separate sub-projects / projects)

- Sub-project A (admin list-parity filters), D (dashboard reports), E (settings cleanup).
- Referral **redemption** write-path (cross-repo: the `primkron.ro` signup site) — display/sync is
  already done.
- The pre-existing grace inconsistency bug (frontend 7-day grace vs the nightly cron cutting
  `is_active` earlier) — logged separately; not fixed here.
- Stripe/Resend per-dealer controls (they're SaaS-level).
