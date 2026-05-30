# Admin Dealer-Detail Rework — Design Spec

**Date:** 2026-05-30
**Status:** Design — subagent-reviewed & corrected (see review notes inline), proceeding to plan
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
a plan feature) is **dropped** — admins cannot turn off anything the plan includes.
`useToggleFeature` (`useAdminData.ts`) is simplified: it only ever upserts `enabled=true` (grant)
or deletes the row (revoke a non-plan grant); it never writes `enabled=false`.

**⚠️ Runtime correctness (review B1):** `dealership_has_feature` returns an override
UNCONDITIONALLY when present, and `useFeatureGate` denies on `enabled=false`
(`useFeatureGate.ts:96-103`, with a passing test). So an existing `enabled=false` row genuinely
BLOCKS access at runtime — it is NOT a display no-op. Today `dealership_features` holds exactly 2
rows, both `enabled=false`. Without cleanup, the new Module tab would render those features
"Inclus în plan / locked ON" while the dealer stays blocked (display-vs-access drift). **D2 MUST
include a data migration** deleting `enabled=false` rows (simplest: all of them, since the UI no
longer supports blocking) so runtime and UI agree.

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
The `ids` tab id is removed from the **local `VALID_TABS` const in `AdminDealerDetail.tsx`** (review:
`useDetailPageTabs` has no internal list; `'ids'` is referenced only in the page file). **Extend the
`AdminDealerDetail` TS interface** (`useAdminDealerDetail.ts`) with `reg_commerce`, `postal_code`,
`bank_branch`, `logo_url` — the RPC returns them via `to_jsonb(d.*)` but the interface omits them,
so §5.1 fields won't type-check otherwise.

### 5.2 Module (relocated Funcționalități — sub-project C)
Primary section: **Funcționalități** — the module features rendered with the §3 entitlement model
(reuse the plan-set resolver + `cellState` logic from the retired `AdminFeatures.tsx`, simplified
to plan-locked / grant / available — no block). Each feature: label + state (Inclus în plan locked
ON / toggle). Uses `useToggleFeature` (simplified) + `useSubscriptionPlans` + the dealer's
`current_plan_code`.
Secondary section: **Înregistrări per modul** — the existing count grid, redesigned (drop the
"0 module activate" badge and the footer note pointing to /funcționalități, since features now live
here). Card-title icon.
**Sub-project C cleanup (review B2/R1):** delete `src/pages/admin/AdminFeatures.tsx` and remove
ALL references to the standalone page so nothing 404s: the route in `AdminRoutes.tsx`, the constant
`administrareFunctionalitati` in `src/lib/routes.ts:95`, the "Funcționalități" sidebar entry in
`AdminSidebar.tsx`, AND the "Feature Flags" dropdown item in the main CRM
`src/components/layout/Header.tsx:273-280` (repoint or remove). Keep `useToggleFeature` (simplified)
+ `useSubscriptionPlans` (now consumed by the Module tab); the Module tab wires its own data
(`useSubscriptionPlans` + the dealer's `current_plan_code` + `dealership_features`). Remove the
now-orphaned `useCreateFeature`, `useDeleteFeature`, `useToggleFeatureForAll` from `useAdminData.ts`
(AdminFeatures was their only consumer; `useToggleFeatureForAll` is itself an `enabled=false`
writer). Remove the "Feature nou" creation button (feature definitions are migration-managed).

### 5.3 Storage
Per-bucket rows keyed by the **real storage bucket** (`storage.objects.bucket_id`): each shows
**count + size + bucket label**. ⚠️ **Review B3:** the current per-bucket *counts* are APP-TABLE row
counts whose keys do NOT map 1:1 to real buckets, and `StorageTab.tsx` hard-codes a partly-fictional
label→bucket map (`car_documents`, `service-files` don't all exist as buckets). New model: the
envelope returns rows grouped by actual `bucket_id`
(`SELECT bucket_id, count(*), sum((metadata->>'size')::bigint) FROM storage.objects
WHERE name LIKE '<dealer_id>/%' GROUP BY bucket_id`) + `total_bytes`; the frontend maps real
bucket_ids → friendly RO labels (fixing the bogus ones). Keep the soft-reference progress bar;
**fix the % font at `StorageTab.tsx:116`** `font-mono` → `font-semibold tabular-nums` (the per-bucket
count at :140 is already correct). **Remove** the explainer paragraph. Card-title icon.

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
> **Review R3/R4 notes:**
> - The current `DocumentsTab` shows template *uploads* (`useAdminTemplateUploads`), not types. This
>   rework REPLACES the primary surface with the document-types table, and keeps uploads as a
>   **secondary card** ("Încărcări recente" + link to `/administrare/documente`) so nothing is lost.
> - "Plan-included for documents" = standard global types ride with the **Documente module**
>   (`module.documents`). **Silver/basic has NO `module.documents`** → a Silver dealer shows zero
>   locked-on standard types (only admin-granted extras); handle that empty state
>   ("Modulul Documente nu e inclus în plan"). Consistent with the entitlement model — confirmed with user.

### 5.6 Plan & Billing
FieldGrid layout (not the current bespoke card):
- **Card title = subscription/plan name** (e.g. "Platinum"), not "Abonament curent".
- Fields (FieldGrid, copy where useful): **dealership ID** (copy), plan, status, **creat la**
  (`dealership.created_at` — `subscription.created_at` is NOT in the envelope per review R2; use the
  dealership date, or add `s.created_at` to the consolidated D1 envelope migration), **ultima
  reînnoire** (`current_period_start`), **expiră la** (`current_period_end`) **+ "(X zile rămase)"** computed,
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
  - **ISTORIC LOGIN:** recent `login_history` rows (action, **ip_address**, **user_agent**,
    created_at — real column names, per review).
  - **NO password / auth secrets.**
- **Backend:** NEW `admin_member_detail(p_user_id uuid)` RPC — `SECURITY DEFINER`, gated on
  `is_saas_admin(auth.uid())`, returns the profile + all `user_roles` + recent `login_history`
  (bypassing the own-rows-only RLS). Mirrors `admin_dealer_detail`. STABLE.

## 7. Backend additions (migrations + RPC)

1. **ONE consolidated `admin_dealer_detail` envelope migration (in D1, review R5)** — the RPC is a
   full `CREATE OR REPLACE`, so do ALL additions in a single migration to avoid two slices rewriting
   it:
   - `storage_usage`: rows grouped by real `bucket_id` with `{ count, bytes }` + `total_bytes`
     (scan `storage.objects.metadata->>'size'` `WHERE name LIKE '<dealer_id>/%' GROUP BY bucket_id`).
   - `dealership.logo_url` (JOIN `dealership_settings`) for the Branding section.
   - `subscription.created_at` (for Plan & Billing "creat la").
   - (optional) ANAF `token_type`.
   - Extend the `AdminDealerDetail` TS interface accordingly (+ `reg_commerce`, `postal_code`,
     `bank_branch`, `logo_url`).
2. **New `admin_member_detail(p_user_id)` RPC** (§6) — D7.
3. **New table `dealership_document_type_settings`** (`dealership_id`, `document_type_id`,
   `enabled bool`, `enabled_at`, `enabled_by`, unique `(dealership_id, document_type_id)`) +
   RLS (saas_admin manage; SELECT scoped, mirroring `document_types_admin_write`) + grant/revoke
   RPC. Powers the Documente per-dealer grants (§5.5) — D4.
4. **Simplify `useToggleFeature`** (§3): grant (`enabled=true` upsert) or revoke (delete row); never
   write `enabled=false`. Audit action `enable_feature` / `disable_feature` (= revoke) preserved.
5. **D2 data-cleanup migration (review B1):** `DELETE FROM dealership_features WHERE enabled = false`
   (the UI no longer supports blocking; prevents display-vs-access drift).

All migrations via Supabase MCP (`apply_migration`). RPCs writing = VOLATILE; reads = STABLE;
`REVOKE … FROM anon`; filter by `is_saas_admin`. (Per `feedback_security_definer_rpc_lessons`.)

## 8. Slicing (for writing-plans)

- **D1 — Cross-cutting + Info merge + envelope migration:** the SINGLE consolidated
  `admin_dealer_detail` migration (logo_url + per-bucket bytes/bucket_id + subscription.created_at +
  TS interface extension); sticky-header simplify; card-title-icon convention; Info tab (merge
  Overview+IDs via FieldGrid); grace util. (D3/D5 are then frontend-only — no further envelope edits.)
- **D2 — Module tab + Funcționalități relocation (C):** entitlement model + simplified
  `useToggleFeature` + **B1 data-cleanup migration** (`DELETE … WHERE enabled=false`); Module tab
  toggles + counts; **full reference cleanup (B2)** — delete AdminFeatures page + route +
  `routes.ts` const + sidebar entry + Header.tsx "Feature Flags" item + **orphan hooks (R1)**.
- **D3 — Storage + Integrări (frontend only):** Storage redesign (real `bucket_id` rows:
  count+size+label) + font fix; Integrări ANAF-only + entitlement + connection status.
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
