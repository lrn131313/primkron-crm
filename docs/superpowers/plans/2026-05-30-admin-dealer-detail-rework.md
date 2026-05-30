# Admin Dealer-Detail Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) to implement task-by-task. Steps use checkbox (`- [ ]`). **Read the cited current file before editing it** — this plan gives exact fragments/new code + precise modify instructions; the per-tab *design* detail lives in the spec.

**Goal:** Rework `admin.primkron.ro/administrare/dealeri/:id` to the CRM gold standard: rich merged Info tab, unified per-dealer entitlement model (features/documents/integrations), storage detail, grace-aware Plan & Billing, premium referral, polished onboarding, a team-member detail page; relocate Funcționalități into the Module tab and retire it.

**Architecture:** Reuse the already-migrated `DetailPageLayout` L-frame + shared `FieldGrid` (`@/components/customers/FieldGrid`). Frontend-heavy + a few targeted backend additions (one consolidated envelope migration in D1, a data-cleanup + nothing else in D2, a new table+RPC in D4, a new RPC in D7).

**Tech Stack:** React 18 · Vite · TS · Tailwind · shadcn · TanStack Query v5 · Supabase · Vitest · Biome.

**Spec:** `docs/superpowers/specs/2026-05-30-admin-dealer-detail-rework-design.md` (`425b20e`). Read §3 (entitlement model), §5 (per-tab), §7 (backend) before starting.

---

## Conventions (every task)

- **Baseline:** `npm run typecheck` 0 errors · `npx vitest run` ≥`1257 passed | 1 skipped` · biome clean (the one pre-existing `noArrayIndexKey` in AdminAuditLog skeleton is allowed).
- **Typecheck:** `npm run typecheck` (NEVER `npx tsc`). Biome auto-format long JSX: `npx biome check --write <file>`.
- **Commit:** `git -c user.email=stanoiloren20@gmail.com commit …` per slice. Push only on explicit request.
- **GitNexus:** admin index STALE → downgrade impact to tsc+tests, note in commit. `mcp__gitnexus__detect_changes` before each commit.
- **Migrations:** Supabase MCP `mcp__supabase__apply_migration` (name = `YYYYMMDDHHMMSS_<slug>`), then `mcp__supabase__generate_typescript_types` if a table changed (or hand-edit `src/integrations/supabase/types.ts`). RPCs writing = VOLATILE; reads = STABLE; `REVOKE … FROM anon`; gate `is_saas_admin(auth.uid())`.
- **Browser verify:** Playwright MCP → isolated Chrome (NOT brave-devtools). `admin.localhost:8080`, login test Platinum (`playwright-platinum@primkron-test.local` / pw in `.env.local`) + TOTP (generate from `TEST_PLATINUM_TOTP_SECRET`). Zero console errors except the deferred `profiles` 500.
- **Test-account dealers (for verifying entitlements):** Silver (`c71945ad-ddd7-4976-99c3-874099c30cab`), Gold (`826829df-8907-45f4-936b-df56d55d2caa`), Platinum (`f2a1d2a7-704a-46a0-bfb2-706155b117eb`).
- **Plan tiers:** basic=Silver(`features: []`), premium=Gold(incl `module.documents`), enterprise=Platinum(adds `module.invoices`,`module.integrations`). `PLAN_LABEL` in `src/lib/planLabels.ts`.
- **Visual-change testing:** no brittle className snapshot tests — verification = tsc + suite-stays-green + browser. Real unit tests only where a pure function exists (e.g. `deriveSubscriptionDisplay`, entitlement resolver).

---

# Slice D1 — Envelope migration + cross-cutting + Info merge

**Files:**
- Migration (MCP): `…_admin_dealer_detail_envelope_v2` (consolidated)
- Modify: `src/hooks/useAdminDealerDetail.ts` (interface)
- Create: `src/components/admin/dealer-detail/deriveSubscriptionDisplay.ts` (+ test)
- Modify: `src/pages/admin/AdminDealerDetail.tsx` (header, VALID_TABS, merge Info tab, card icons)

### Task D1.1 — Consolidated envelope migration

- [ ] **Read first:** the current `admin_dealer_detail` body — `mcp__supabase__list_migrations` then read `supabase/migrations/20260528140000_admin_dealer_detail_extended_envelope.sql`. Reproduce it verbatim and apply ONLY these additions (keep everything else identical):
  1. **storage_usage** → replace the per-app-table count block with a real-bucket grouping:
     ```sql
     -- storage_usage: rows keyed by REAL storage bucket_id
     'storage_usage', (
       SELECT jsonb_build_object(
         'total_bytes', COALESCE(SUM((o.metadata->>'size')::bigint), 0),
         'buckets', COALESCE(jsonb_agg(jsonb_build_object(
           'bucket', b.bucket_id, 'count', b.cnt, 'bytes', b.bytes
         ) ORDER BY b.bytes DESC), '[]'::jsonb)
       )
       FROM (
         SELECT o2.bucket_id, COUNT(*) AS cnt,
                COALESCE(SUM((o2.metadata->>'size')::bigint),0) AS bytes
         FROM storage.objects o2
         WHERE o2.name LIKE p_dealer_id::text || '/%'
         GROUP BY o2.bucket_id
       ) b
       CROSS JOIN LATERAL (SELECT 1) _   -- (no-op; keeps SUM over all rows below valid)
     ),
     ```
     > Simpler/safer form if the LATERAL feels off — compute total separately:
     > `total_bytes` = `(SELECT COALESCE(SUM((metadata->>'size')::bigint),0) FROM storage.objects WHERE name LIKE p_dealer_id::text||'/%')`, and `buckets` = the grouped `jsonb_agg`. Use whichever is cleanest; the contract is `{ total_bytes:int, buckets:[{bucket,count,bytes}] }`.
  2. **dealership logo** → the `dealership` key is `to_jsonb(d.*)`; add `|| jsonb_build_object('logo_url', ds.logo_url)` by LEFT JOIN `dealership_settings ds ON ds.dealership_id = d.id`. (Also exposes `ds` for the optional `anaf token_type` in integrations.)
  3. **subscription.created_at** → add `'created_at', s.created_at` to the subscription `jsonb_build_object`.
  4. (optional) integrations.anaf → add `'token_type', ds.anaf_token_type`.
- [ ] Apply via `mcp__supabase__apply_migration`. Verify: `mcp__supabase__execute_sql` → `SELECT admin_dealer_detail('826829df-8907-45f4-936b-df56d55d2caa')` returns `storage_usage.buckets`, `dealership.logo_url`, `subscription.created_at`.

### Task D1.2 — Extend the TS interface

- [ ] **Read** `src/hooks/useAdminDealerDetail.ts`. In the `dealership` sub-interface add: `reg_commerce: string | null; postal_code: string | null; bank_branch: string | null; logo_url: string | null;`. In `subscription` add `created_at: string | null;`. Replace `storage_usage` type with `{ total_bytes: number; buckets: { bucket: string; count: number; bytes: number }[] }`. In `integrations.anaf` add `token_type?: string | null`.
- [ ] `npm run typecheck` → expect errors ONLY in `StorageTab.tsx` (old storage_usage shape) — that's fixed in D3. To keep D1 green, temporarily leave `StorageTab` consuming the old fields is impossible (shape changed). **Therefore: do the StorageTab structural read-fix as part of D1.2** (point it at `usage.buckets` minimally) OR sequence the storage_usage shape change into D3. **Decision: keep storage_usage shape change in D1 (envelope is one migration) and fix StorageTab in D1.2** — see D3 for the full redesign; here just make it compile + render counts/bytes from `usage.buckets`.

### Task D1.3 — `deriveSubscriptionDisplay` util + test (grace)

- [ ] Create `src/components/admin/dealer-detail/deriveSubscriptionDisplay.ts`:
  ```ts
  const GRACE_MS = 7 * 24 * 60 * 60 * 1000;
  export interface SubDisplay {
    daysRemaining: number | null;        // to current_period_end (can be negative)
    isExpired: boolean;                  // past period_end + grace
    isInGrace: boolean;                  // past period_end, within grace
    graceDaysRemaining: number | null;   // to period_end + 7d
  }
  export function deriveSubscriptionDisplay(
    sub: { current_period_end: string | null; status: string } | null,
    now: number,
  ): SubDisplay {
    if (!sub?.current_period_end) return { daysRemaining: null, isExpired: sub?.status === 'expired', isInGrace: false, graceDaysRemaining: null };
    const end = new Date(sub.current_period_end).getTime();
    const graceEnd = end + GRACE_MS;
    const dayMs = 24 * 60 * 60 * 1000;
    const isExpired = sub.status === 'expired' || now >= graceEnd;
    const isInGrace = !isExpired && now >= end;
    return {
      daysRemaining: Math.ceil((end - now) / dayMs),
      isExpired,
      isInGrace,
      graceDaysRemaining: isInGrace ? Math.ceil((graceEnd - now) / dayMs) : null,
    };
  }
  ```
- [ ] Create `src/components/admin/dealer-detail/__tests__/deriveSubscriptionDisplay.test.ts`: assert (a) active future end → daysRemaining>0, not grace/expired; (b) end 3 days ago → isInGrace, graceDaysRemaining≈4; (c) end 10 days ago → isExpired; (d) null end → nulls. Pass a fixed `now` (no Date.now in the util's caller test).
- [ ] `npx vitest run src/components/admin/dealer-detail/__tests__/deriveSubscriptionDisplay.test.ts` → PASS.

### Task D1.4 — Sticky header simplify + card-title-icon convention

- [ ] **Read** `src/pages/admin/AdminDealerDetail.tsx`. In the `identity` node (currently icon + name + cui + plan badge + active badge), remove the CUI `<span>`, the plan `<Badge>`, and the active `<Badge>` — keep only the building icon + `<h1 className="text-xl font-bold truncate">{d.company_name}</h1>`.
- [ ] Card-title-icon convention: each tab's primary card gets its sidebar icon on the title. For FieldGrid-based cards pass `icon={…}`; for the bespoke tab components, add the icon to their card header in their own slices (D2–D7). (Onboarding already has it — reference.)

### Task D1.5 — Merge Overview + IDs into one Info tab

- [ ] In `AdminDealerDetail.tsx`: remove `'ids'` from the local `VALID_TABS` const and delete the `ids` `DetailPageTab` entry + its sidebar item. (`'ids'` appears only in this file.)
- [ ] Replace the `overview` tab content with a FieldGrid composition mirroring `CustomerIdentityCard.tsx` (read it). One outer card (`rounded-xl border bg-card p-5`, header `flex items-center justify-between mb-4 h-8` with the LayoutDashboard icon + title "Prezentare"), then stacked `<FieldGrid bare collapsible defaultExpanded storageKey="admin-dealer-<section>" .../>`:
  - **COMPANIE:** company_name, cui (copy), reg_commerce, email (copy, linkType email), phone (copy, linkType phone).
  - **CONTACT / ADRESĂ:** address, city, county, country, postal_code.
  - **FISCAL & BANCAR:** vat_payer→'Da'/'Nu', iban (copy), bank_name, bank_branch.
  - **BRANDING:** logo thumbnail if `d.logo_url` (render an `<img>` above/within the section, else em-dash).
  - **ONBOARDING:** "X / 7 pași" + completed_at (or a link to the Onboarding tab).
  - **SISTEM:** dealership id (copy), owner name + email + last login (from `owner_profile`), created_at, status, is_active→'Activ'/'Inactiv'.
  - Use `FieldDef` shape `{ label, value, copyable?, linkType? }`. Keep the KPI counts strip (already in kpiConfigs from the prior slice).
- [ ] Verify D1: `npm run typecheck` 0 errors · `npx vitest run` baseline · `npx biome check --write` the touched files · browser-verify Info tab on all 3 tier dealers (sections render, copy works, header shows only the name). `mcp__gitnexus__detect_changes`; commit `feat(admin): dealer-detail envelope v2 + merged Info tab + simplified header (Slice D1)`.

---

# Slice D2 — Module tab + entitlement model + Funcționalități removal

**Files:** Modify `src/hooks/useAdminData.ts` (`useToggleFeature`), `src/components/admin/dealer-detail/ModulesTab.tsx`, `src/pages/admin/AdminDealerDetail.tsx` (Module tab wiring); migration (MCP) data-cleanup; delete `src/pages/admin/AdminFeatures.tsx`; modify `src/routes/AdminRoutes.tsx`, `src/lib/routes.ts`, `src/components/layout/AdminSidebar.tsx`, `src/components/layout/Header.tsx`.

### Task D2.1 — Data-cleanup migration (B1)
- [ ] Apply migration `…_drop_feature_block_overrides`: `DELETE FROM public.dealership_features WHERE enabled = false;` Verify `SELECT count(*) FROM dealership_features WHERE enabled=false` → 0.

### Task D2.2 — Simplify `useToggleFeature`
- [ ] **Read** `useAdminData.ts` `useToggleFeature` (currently upserts both directions + deletes on revert-to-plan). New contract: input `{ dealershipId, featureCode, enabled, planGrants }` where `enabled` is the CURRENT effective state. Compute `next = !enabled`. **If `next === true`** → upsert `{ dealership_id, feature_code, enabled: true, enabled_at: now, enabled_by: user.id }` onConflict `dealership_id,feature_code`. **If `next === false`** → it can only be a non-plan grant being revoked → DELETE the row. **Never write `enabled=false`.** (Plan-included features won't call this — their toggle is locked, see D2.3.) Keep audit log: action `next ? 'enable_feature' : 'disable_feature'`.
- [ ] If a `deriveSubscriptionDisplay`-style unit test exists for toggle logic, none needed — verified via browser + tsc.

### Task D2.3 — Module tab (toggles + counts)
- [ ] **Read** the retired `AdminFeatures.tsx` for `planFeatureSet` (from `useSubscriptionPlans`) + `cellState` resolver + `CELL_META`. Port a simplified resolver into the Module tab: states = `plan` (locked ON, "Inclus în plan", non-interactive) | `granted` (override enabled, interactive toggle ON) | `available` (interactive toggle OFF). NO `blocked` state.
- [ ] **Read** `ModulesTab.tsx`. Rebuild it as two sections inside the card (title icon = Boxes):
  - **Funcționalități:** the module features list. Each row: label + a Switch (shadcn `@/components/ui/switch`) — disabled+checked for `plan`; interactive for `granted`/`available`. onCheckedChange → `toggleFeature.mutate({ dealershipId, featureCode, enabled: effective, planGrants: inPlan })`. Needs feature defs (`useFeatureDefinitions`), the dealer's plan code + plan feature set (`useSubscriptionPlans`), the dealer's overrides (`useDealershipFeatures(dealershipId)`).
  - **Înregistrări per modul:** the existing count grid (cars/customers/leads/test_drives/sales/contracts/invoices/tasks/service/notifications) — keep, redesign lightly, **drop the "N module activate" badge and the footer note** pointing to /funcționalități.
- [ ] Wire the Module tab content in `AdminDealerDetail.tsx` to pass `dealershipId` + `current_plan_code` (the page needs the plan code — it's in `subscription.plan_code`).
- [ ] Verify entitlement on the 3 tier dealers: Silver (no module features in plan → all toggles `available`/off, can grant), Gold (module.documents locked ON), Platinum (documents+invoices+integrations locked ON). Toggle a non-plan feature ON→creates override; OFF→deletes it. Plan feature toggle is disabled.

### Task D2.4 — Remove Funcționalități everywhere (B2/R1)
- [ ] Delete `src/pages/admin/AdminFeatures.tsx`.
- [ ] `AdminRoutes.tsx`: remove the `AdminFeatures` lazy import + its `<Route path="/administrare/functionalitati" …>`.
- [ ] `src/lib/routes.ts:95`: remove `administrareFunctionalitati`.
- [ ] `AdminSidebar.tsx`: remove the "Funcționalități" nav item.
- [ ] `src/components/layout/Header.tsx:273-280`: remove the "Feature Flags" dropdown item (opens `adminUrl('/administrare/functionalitati')`).
- [ ] `useAdminData.ts`: remove orphaned `useCreateFeature`, `useDeleteFeature`, `useToggleFeatureForAll` (AdminFeatures was the only consumer).
- [ ] Verify: `npm run typecheck` 0 errors (no dangling imports), grep `functionalitati` → 0 in src, `npx vitest run` baseline, biome clean. Browser: `/administrare/functionalitati` no longer in sidebar; Module tab works. `detect_changes`; commit `feat(admin): relocate features into Module tab + entitlement model, retire Funcționalități (Slice D2)`.

---

# Slice D3 — Storage + Integrări (frontend only)

**Files:** Modify `src/components/admin/dealer-detail/StorageTab.tsx`, `src/components/admin/dealer-detail/IntegrationsTab.tsx`.

### Task D3.1 — Storage redesign
- [ ] **Read** `StorageTab.tsx`. Consume the new `usage.buckets: {bucket,count,bytes}[]` + `usage.total_bytes`. Render one row per real bucket: friendly RO label (a `BUCKET_LABELS: Record<string,string>` map — e.g. `car_images`→"Imagini mașini", `customer-files`→"Documente clienți", `sale-files`→"Documente vânzări", `service-photos`→"Poze service", `incident-files`→"Incidente service", `contract-files`→"Atașamente contracte", `task-attachments`→"Atașamente sarcini", `dealership_assets`→"Branding/asset-uri", etc. — include all real buckets; fallback = the raw bucket_id) + **count** + **formatted size** (reuse `formatBytes`). Keep the soft-reference progress bar (total vs 1GB).
- [ ] **Fix the % font** (line ~116): `font-mono` → `font-semibold tabular-nums`.
- [ ] **Remove** the explainer paragraph ("Bytes calculat prin scanare storage.objects…").
- [ ] Card-title icon = HardDrive.

### Task D3.2 — Integrări ANAF-only
- [ ] **Read** `IntegrationsTab.tsx`. Remove the Stripe + Resend `IntegrationCard`s. Keep ONLY ANAF SPV, no badges. Render: (a) entitlement line — ANAF availability via `module.integrations` (plan-locked or admin grant — reuse the D2.3 resolver if cleanly shareable, else show "Inclus în plan"/"Activat manual"/"Indisponibil"); (b) connection status as plain text rows (no badges): Conectat/Neconectat (`integrations.anaf.connected`), Mod (test/prod from `test_mode`), Ultima sincronizare (`last_sync` + `last_sync_count`), Token expiră (`token_expires_at`). Card-title icon = LinkIcon.
- [ ] Verify D3: tsc/vitest/biome + browser Storage (real buckets, count+size, fixed font, no explainer) + Integrări (ANAF only, no Stripe/Resend, no badges). `detect_changes`; commit `feat(admin): storage detail by real bucket + ANAF-only Integrări (Slice D3)`.

---

# Slice D4 — Documente (per-dealer document-type grants)

**Files:** Migration (MCP) new table + RLS + RPC; modify `src/components/admin/dealer-detail/DocumentsTab.tsx`; new hook in `src/hooks/` (or extend `useDocumentTypes.ts`).

### Task D4.1 — Table + RLS + RPC
- [ ] Apply migration `…_dealership_document_type_settings`:
  ```sql
  CREATE TABLE public.dealership_document_type_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    document_type_id uuid NOT NULL REFERENCES public.document_types(id) ON DELETE CASCADE,
    enabled boolean NOT NULL DEFAULT true,
    enabled_at timestamptz DEFAULT now(),
    enabled_by uuid REFERENCES auth.users(id),
    UNIQUE (dealership_id, document_type_id)
  );
  ALTER TABLE public.dealership_document_type_settings ENABLE ROW LEVEL SECURITY;
  -- saas_admin manage; SELECT scoped to own dealership OR admin (mirror document_types policies)
  CREATE POLICY "ddts admin manage" ON public.dealership_document_type_settings
    FOR ALL USING (public.is_saas_admin(auth.uid())) WITH CHECK (public.is_saas_admin(auth.uid()));
  CREATE POLICY "ddts select own" ON public.dealership_document_type_settings
    FOR SELECT USING (
      public.is_saas_admin(auth.uid())
      OR dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    );
  ```
  Then a grant/revoke RPC (VOLATILE, SECURITY DEFINER, `is_saas_admin` gate, `REVOKE … FROM anon`):
  ```sql
  CREATE OR REPLACE FUNCTION public.admin_set_document_type_for_dealer(
    p_dealership_id uuid, p_document_type_id uuid, p_enabled boolean)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
  BEGIN
    IF NOT public.is_saas_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
    IF p_enabled THEN
      INSERT INTO public.dealership_document_type_settings(dealership_id, document_type_id, enabled, enabled_by)
      VALUES (p_dealership_id, p_document_type_id, true, auth.uid())
      ON CONFLICT (dealership_id, document_type_id) DO UPDATE SET enabled = true, enabled_at = now(), enabled_by = auth.uid();
    ELSE
      DELETE FROM public.dealership_document_type_settings WHERE dealership_id = p_dealership_id AND document_type_id = p_document_type_id;
    END IF;
  END $$;
  REVOKE ALL ON FUNCTION public.admin_set_document_type_for_dealer(uuid,uuid,boolean) FROM anon, public;
  GRANT EXECUTE ON FUNCTION public.admin_set_document_type_for_dealer(uuid,uuid,boolean) TO authenticated;
  ```
- [ ] Regenerate types (`mcp__supabase__generate_typescript_types`) or hand-add the table to `types.ts`.

### Task D4.2 — Documente tab
- [ ] **Read** `DocumentsTab.tsx` + `src/hooks/useDocumentTypes.ts`. Rebuild Documente tab as: primary card "Tipuri documente" (icon FileText) = table of document types for the dealer. Rows: standard global types (`dealership_id IS NULL`, active) → **locked ON "Standard"** when the dealer has `module.documents` (entitlement); this dealer's custom types → toggleable; extra grants via the new RPC. Empty-state for Silver ("Modulul Documente nu e inclus în plan"). Secondary card "Încărcări recente" = the existing `useAdminTemplateUploads` summary + link to `/administrare/documente` (don't lose it).
- [ ] New hook `useDealershipDocTypeSettings(dealershipId)` (SELECT the settings rows) + a mutation calling `admin_set_document_type_for_dealer`.
- [ ] Verify D4: tsc/vitest/biome + browser on Gold (standard types locked) + Silver (empty-state) + grant/revoke an extra type. `detect_changes`; commit `feat(admin): per-dealer document-type grants on Documente tab (Slice D4)`.

---

# Slice D5 — Plan & Billing (frontend only)

**Files:** Modify `src/components/admin/dealer-detail/PlanBillingTab.tsx`.

### Task D5.1 — FieldGrid restructure + grace + actions
- [ ] **Read** `PlanBillingTab.tsx`. Replace the bespoke summary with a FieldGrid card whose **title = the plan name** (`PLAN_LABEL[subscription.plan_code]`, fallback code), icon = CreditCard. Fields (FieldGrid, copy where useful): dealership ID (copy), plan, status, creat la (`dealership.created_at`), ultima reînnoire (`current_period_start`), expiră la (`current_period_end`) + computed "(X zile rămase)" from `deriveSubscriptionDisplay`, grace line when `isInGrace` ("Expirat — încă N zile de grație") / "Expirat" when `isExpired`, trial end if trialing, cancelled_at + cancel_reason if cancelled, Stripe customer/subscription id (copy).
- [ ] Keep all dialogs/handlers (`useAdminChangePlan/Extend/Activate/Deactivate`). Render the action buttons (Schimbă plan / Prelungește / Anulează [+ Activează/Reactivează]) **without icons**, in a `grid grid-cols-1 sm:grid-cols-3 gap-2` (3 per row). **Remove** the "Toate acțiunile se înregistrează în jurnalul de audit." sentence.
- [ ] Verify D5: tsc/vitest/biome + browser (title=plan name, dealership id+copy, days remaining, grace state on an expired-in-grace dealer if available, 3-per-row no-icon buttons, dialogs still work). `detect_changes`; commit `feat(admin): Plan & Billing FieldGrid + grace + 3-per-row actions (Slice D5)`.

---

# Slice D6 — Referral + Onboarding polish (frontend only)

**Files:** Modify `src/components/admin/dealer-detail/ReferralTab.tsx`, `src/components/admin/dealer-detail/OnboardingTab.tsx`.

### Task D6.1 — Referral premium redesign
- [ ] **Read** `ReferralTab.tsx`. Keep the data (`referral` envelope: code, max_uses, referred_by, referred_count, pending_count). Redesign premium/airy: prominent code with copy button, usage (referred_count / max_uses) as a subtle progress element, "Invitat de" lineage block, activate/pending as clean stat cells. Card-title icon = UserPlus. No data/sync change (CRM page + envelope already work).

### Task D6.2 — Onboarding polish
- [ ] **Read** `OnboardingTab.tsx`. Polish: nicer step rows (done = filled green check; pending = hollow), clearer progress bar, completed_at. Card-title icon = Sparkles (already present — keep as the convention reference).
- [ ] Verify D6: tsc/vitest/biome + browser (referral card premium; onboarding polished). `detect_changes`; commit `feat(admin): premium Referral + Onboarding polish (Slice D6)`.

---

# Slice D7 — Team-member detail page

**Files:** Migration (MCP) `admin_member_detail` RPC; create `src/hooks/useAdminMemberDetail.ts`; create `src/pages/admin/AdminMemberDetail.tsx`; modify `src/routes/AdminRoutes.tsx`, `src/components/admin/dealer-detail/TeamTab.tsx`.

### Task D7.1 — `admin_member_detail` RPC
- [ ] Apply migration `…_admin_member_detail`:
  ```sql
  CREATE OR REPLACE FUNCTION public.admin_member_detail(p_user_id uuid)
  RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
  DECLARE v jsonb;
  BEGIN
    IF NOT public.is_saas_admin(auth.uid()) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
    SELECT jsonb_build_object(
      'profile', to_jsonb(p.*) - 'notification_preferences',
      'roles', COALESCE((SELECT jsonb_agg(ur.role) FROM user_roles ur WHERE ur.user_id = p.id), '[]'::jsonb),
      'login_history', COALESCE((SELECT jsonb_agg(jsonb_build_object(
          'id', lh.id, 'action', lh.action, 'ip_address', lh.ip_address,
          'user_agent', lh.user_agent, 'created_at', lh.created_at
        ) ORDER BY lh.created_at DESC)
        FROM (SELECT * FROM login_history WHERE user_id = p.id ORDER BY created_at DESC LIMIT 20) lh), '[]'::jsonb)
    ) INTO v FROM profiles p WHERE p.id = p_user_id;
    IF v IS NULL THEN RAISE EXCEPTION 'member_not_found' USING ERRCODE='P0002'; END IF;
    RETURN v;
  END $$;
  REVOKE ALL ON FUNCTION public.admin_member_detail(uuid) FROM anon, public;
  GRANT EXECUTE ON FUNCTION public.admin_member_detail(uuid) TO authenticated;
  ```
- [ ] Verify via `execute_sql` with a known member id.

### Task D7.2 — Hook + page + route + links
- [ ] Create `src/hooks/useAdminMemberDetail.ts` (`useQuery(['admin-member-detail', userId])` → `supabase.rpc('admin_member_detail', { p_user_id })`).
- [ ] Create `src/pages/admin/AdminMemberDetail.tsx` using `DetailPageLayout` (or a single FieldGrid card). Sticky header = member name + back to the dealer detail (`/administrare/dealeri/:id`). FieldGrid sections: **PROFIL** (full_name, first/last, email copy, phone copy, position, role(s), language), **SISTEM** (user id copy, dealership, is_active, data adăugării=created_at, last active=last_login, created_by), **ISTORIC LOGIN** (login_history rows: action, ip_address, user_agent, created_at). No password.
- [ ] `AdminRoutes.tsx`: lazy import + `<Route path="/administrare/dealeri/:id/membri/:userId" element={<AdminMemberDetail />} />` under `AdminLayout`.
- [ ] `TeamTab.tsx`: wrap each member row in a link to `/administrare/dealeri/${dealershipId}/membri/${member.id}` (TeamTab needs `dealershipId` — pass it from the page). Hover + chevron affordance.
- [ ] Verify D7: tsc/vitest/biome + browser (click a member from Team → member page renders full data, login history, no password; invalid userId → clean 404 via the RPC P0002 → ErrorCard). `detect_changes`; commit `feat(admin): team-member detail page + admin_member_detail RPC (Slice D7)`.

---

## Self-review (spec coverage)
- Entitlement model + no-block + useToggleFeature simplify + B1 cleanup → D2 ✓
- Envelope v2 (logo/bytes/created_at) consolidated in one migration → D1 ✓ (R5)
- Merge Overview+IDs + FieldGrid + sticky header + card icons + VALID_TABS local → D1 ✓
- Storage real-bucket + font + drop explainer → D3 ✓ (B3, inaccuracy 4)
- Integrări ANAF-only no badges → D3 ✓
- Documente per-dealer grants + table + RPC + uploads secondary + Silver empty → D4 ✓ (R3/R4)
- Plan & Billing FieldGrid + grace + 3-per-row no-icon + drop audit + created_at proxy → D5 ✓ (R2)
- Referral premium + Onboarding polish → D6 ✓
- Member page + RPC (ip_address/user_agent) → D7 ✓ (inaccuracy 3)
- Full Funcționalități reference removal (routes.ts, Header.tsx, orphan hooks) → D2 ✓ (B2/R1)

**Order/deps:** D1 envelope first (D3/D5 depend on its shape); D2 independent of D3-D7; D4/D7 add their own backend; D7 last (independent surface). Each slice independently shippable + verifiable.
