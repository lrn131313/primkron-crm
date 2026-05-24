# Plan Tier Gating — Design Spec

**Status:** Approved, awaiting implementation
**Author:** Lorenzo (with Claude)
**Date:** 2026-05-18
**Start of implementation:** 2026-05-19

## Relationship to prior work

This spec is the **second layer** of subscription gating in the CRM.

| Layer | Spec | Helper function | What it checks |
|---|---|---|---|
| 1. Subscription state | `2026-03-22-subscription-gating-design.md` | `is_subscription_active(dealership_id)` | Is the dealership's subscription active (trial/active/grace)? Blocks everything when no. |
| 2. **Plan tier (this spec)** | `2026-05-18-plan-tier-gating-design.md` | `dealership_has_feature(dealership_id, feature_code)` | Within an active subscription, which modules does the chosen plan unlock? |

Layer 1 runs first (if subscription inactive → nothing works). Layer 2 runs only when Layer 1 passes.

## Overview

Primkron CRM is sold in 3 plans: Silver / Gold / Platinum. Each unlocks a different set of modules. This spec defines:

- The **catalog of gated features** and the **plan → feature map**
- The **server-side enforcement** (RLS + RPC guards + edge-function checks)
- The **frontend gating** (hook, components, integration points)
- The **upgrade UX** (lock screens, `/planuri` integration)
- The **testing**, **rollout**, and **rollback** strategy

Lockout UX is **padlock + click → upgrade page** (chosen by user 2026-05-18): locked modules remain visible in sidebar and detail-page tabs with a 🔒 badge; clicking opens a lock screen with a CTA to `/planuri`.

## Plan tier map

Plan codes in the DB are `basic / premium / enterprise`; display names are `Silver / Gold / Platinum` (in `subscription_plans.name`).

Stripe's `metadata.plan_key` uses `silver/gold/platinum` — that mismatch with DB `code` is **out of scope** for this spec; tracked as a separate cleanup. Gating logic uses the DB `code`.

| Module | Route | Silver (`basic`) | Gold (`premium`) | Platinum (`enterprise`) |
|---|---|---|---|---|
| Acasă / Dashboard | `/dashboard` | ✓ | ✓ | ✓ |
| Clienți | `/clienti` | ✓ | ✓ | ✓ |
| Inventar (Mașini) | `/masini` | ✓ | ✓ | ✓ |
| Lead pipeline | `/pipeline` | ✓ | ✓ | ✓ |
| Rapoarte | `/rapoarte` | ✓ | ✓ | ✓ |
| Calendar | `/calendar` | ✓ | ✓ | ✓ |
| Alerte | `/alerte` | ✓ | ✓ | ✓ |
| Comparare | `/comparare` | ✓ | ✓ | ✓ |
| Recomandă | `/recomanda` | ✓ | ✓ | ✓ |
| Setări / Cont / Plan | `/setari` etc. | ✓ | ✓ | ✓ |
| **Test Drive** | `/test-drive` | ❌ | ✓ | ✓ |
| **Documente** | `/documente` | ❌ | ✓ | ✓ |
| **Sarcini** | `/sarcini` | ❌ | ✓ | ✓ |
| **Mesaje** | `/mesaje` | ❌ | ✓ | ✓ |
| **Vânzări** | `/vanzari` | ❌ | ✓ | ✓ |
| **Service** | `/service` | ❌ | ✓ | ✓ |
| **Facturi** | `/facturi` | ❌ | ❌ | ✓ |
| **Automatizări** | `/automatizari` | ❌ | ❌ | ✓ |
| **Integrări** | `/integrari` | ❌ | ❌ | ✓ |

**Always-on rule:** Car reservation (48h hold + avans) works on all plans. It is **not** a gated feature.

## Feature catalog (9 keys)

```ts
// src/lib/featurePlans.ts
export type FeatureKey =
  | 'module.test_drive'
  | 'module.documents'
  | 'module.tasks'
  | 'module.messages'
  | 'module.sales'
  | 'module.service'
  | 'module.invoices'
  | 'module.automations'
  | 'module.integrations';

export type PlanCode = 'basic' | 'premium' | 'enterprise';

const premiumExtras: FeatureKey[] = [
  'module.test_drive','module.documents','module.tasks',
  'module.messages','module.sales','module.service',
];
const enterpriseExtras: FeatureKey[] = [
  'module.invoices','module.automations','module.integrations',
];

export const PLAN_FEATURES: Record<PlanCode, FeatureKey[]> = {
  basic:      [],
  premium:    premiumExtras,
  enterprise: [...premiumExtras, ...enterpriseExtras],
};

export const FEATURE_LABELS: Record<FeatureKey, { title: string; description: string; minPlan: 'Gold' | 'Platinum' }> = {
  'module.test_drive':  { title: 'Test Drive', description: 'Programare și gestionare test drive-uri.', minPlan: 'Gold' },
  'module.documents':   { title: 'Documente',  description: 'Generare contracte cu semnătură electronică.', minPlan: 'Gold' },
  'module.tasks':       { title: 'Sarcini',    description: 'Organizează echipa cu sarcini, atribuire și termene.', minPlan: 'Gold' },
  'module.messages':    { title: 'Mesaje',     description: 'Chat intern între membrii dealership-ului.', minPlan: 'Gold' },
  'module.sales':       { title: 'Vânzări',    description: 'Închide vânzări, gestionează ciclul complet.', minPlan: 'Gold' },
  'module.service':     { title: 'Service',    description: 'Atelier auto: comenzi, parcuri, status.', minPlan: 'Gold' },
  'module.invoices':    { title: 'Facturi',    description: 'Emitere și gestionare facturi fiscale.', minPlan: 'Platinum' },
  'module.automations': { title: 'Automatizări', description: 'Reguli automate între module.', minPlan: 'Platinum' },
  'module.integrations':{ title: 'Integrări',  description: 'Conectare cu servicii externe.', minPlan: 'Platinum' },
};
```

Always-on modules (Clienți, Inventar, Pipeline, Rapoarte, etc.) are deliberately **not** in the catalog — no key means no gate can ever apply.

## Architecture — Approach C (hybrid)

Code is the typed source of truth. The DB stores the same data (seeded via migration) so it can be referenced from RLS predicates. A CI drift check prevents the two from diverging.

```
┌─────────────────────────────────────────────────────┐
│  src/lib/featurePlans.ts                            │
│  (typed source of truth)                            │
└─────┬───────────────────────────────┬───────────────┘
      │                               │
      ▼                               ▼
┌─────────────────────────┐  ┌─────────────────────────┐
│  Frontend                │  │  Migration              │
│  useFeatureGate(key)     │  │  ─ feature_definitions  │
│  <LockedBadge/>          │  │  ─ subscription_plans   │
│  <FeatureLock/>          │  │    .features (jsonb)    │
└─────────────────────────┘  └────────┬────────────────┘
                                       │
                                       ▼
                              ┌──────────────────────────┐
                              │  DB layer                │
                              │  dealership_has_feature()│
                              │  RLS predicates          │
                              │  RPC guards              │
                              └──────────────────────────┘
                                       ▲
                                       │ override
                              ┌────────┴─────────────────┐
                              │  dealership_features     │
                              │  (per-dealership exceptions)│
                              └──────────────────────────┘
```

## Server-side enforcement (3 layers)

### Layer 1 — SQL helper function

```sql
CREATE OR REPLACE FUNCTION public.dealership_has_feature(
  p_dealership_id uuid,
  p_feature_code text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER STABLE
SET search_path = public, pg_temp
AS $$
DECLARE v_override boolean; v_features jsonb;
BEGIN
  IF p_dealership_id IS NULL OR p_feature_code IS NULL THEN
    RETURN false;
  END IF;

  -- Per-dealership override beats plan baseline
  SELECT enabled INTO v_override FROM dealership_features
   WHERE dealership_id = p_dealership_id AND feature_code = p_feature_code LIMIT 1;
  IF v_override IS NOT NULL THEN RETURN v_override; END IF;

  -- Plan baseline (jsonb array on subscription_plans.features)
  SELECT sp.features INTO v_features
    FROM subscriptions s JOIN subscription_plans sp ON sp.id = s.plan_id
   WHERE s.dealership_id = p_dealership_id
     AND s.status IN ('trial','active','grace','suspended')
   ORDER BY s.created_at DESC LIMIT 1;

  RETURN v_features ? p_feature_code;
END $$;

REVOKE EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) TO authenticated;
```

**Why `SECURITY INVOKER` not `DEFINER`:** with `INVOKER`, RLS on the underlying tables filters naturally — passing another tenant's `dealership_id` returns 0 rows → feature denied. No INV-54 leak risk.

### Layer 2 — RLS predicate on the 9 gated tables

Tables: `tasks` (+ `task_assignments` if exists), `test_drives` (+ `test_drive_documents`), `contracts` (+ `contract_documents`, `contract_versions`), `messages` (+ `conversations`), `sales` (+ `payment_records`, `sale_status_transitions`), `service_orders` (+ children), `invoices` (+ `invoice_lines`), automations tables, integrations tables.

**Automation / integration table list pinpointed at implementation start (Day 2 morning):** `SELECT table_name FROM information_schema.columns WHERE column_name='dealership_id' AND table_schema='public'` + intersect with module surface area. Migration is parameterized over the table list so additions are one-line edits.

For each table, the predicate is **added** (not replaced) to the existing USING / WITH CHECK:

```sql
AND (SELECT public.dealership_has_feature(<table>.dealership_id, 'module.<key>'))
```

The `(SELECT …)` wrap is **mandatory** — Postgres hoists to InitPlan (one evaluation per query, not per row). Same pattern as PERF-1.

Single migration uses a `DO` block walking each table, idempotent on re-run.

### Layer 3 — RPC guards (defense-in-depth)

Every existing RPC that mutates a gated table gets a guard at the top:

```sql
IF NOT public.dealership_has_feature(v_dealership_id, 'module.<key>') THEN
  RAISE EXCEPTION 'feature_not_in_plan' USING HINT = 'module.<key>';
END IF;
```

`SECURITY DEFINER` RPCs bypass RLS — without an explicit check inside, they are a hole.

### Edge functions

Service role bypasses RLS. Every edge function touching a gated table calls `dealership_has_feature(dealership_id, feature)` via SQL and returns 403 if false. **Stripe webhook is exempt** (it operates pre-subscription, before plan info is known).

### Tables NOT gated (deliberate)

- All always-on module tables (customers, cars, pipeline, reports, calendar, alerts, etc.)
- Layer-1 tables: `profiles`, `dealerships`, `subscriptions`, `onboarding_progress`, `notifications`, `subscription_plans`, `feature_definitions`, `dealership_features`

### Performance guarantees

- Function is `STABLE` + always invoked inside `(SELECT …)` → hoisted to InitPlan, **one evaluation per query**, not per row
- Required indexes (migration adds if missing):
  - `dealership_features (dealership_id, feature_code)` — unique
  - `subscriptions (dealership_id, status, created_at DESC)` — partial WHERE status IN ('trial','active','grace','suspended')
- Realtime invalidation: existing subscription on `subscriptions` table (in `useSubscriptionStatus`) refreshes the frontend feature cache on plan change

### Downgrade semantics

Downgrade Gold → Silver **keeps data intact** — tasks, test drives, contracts, messages stay in the DB but RLS hides them. Upgrade restores access. Document on `/planuri` so users aren't surprised.

### Error surfacing

RPCs raise `feature_not_in_plan` with `HINT = module.<key>`. Frontend `translateDbError` recognizes this and shows a friendly Romanian toast: *"Această acțiune necesită planul Gold. [Upgradează]"* → click → `/planuri?highlight=tasks`.

RLS-hidden reads return empty quietly (no error toast — the UI shows the lock screen because the route is gated, not because of a query error).

## Frontend gating

### `useFeatureGate(key: FeatureKey)`

Replaces/extends the existing `useFeature(featureCode: string)` hook. Returns:

```ts
type FeatureGateResult = {
  allowed: boolean;
  reason: 'allowed' | 'plan_required' | 'loading';
  minPlan?: 'Gold' | 'Platinum';
  isLoading: boolean;
};
```

Implementation:
- Reads `useSubscriptionStatus().planCode`
- Cross-references `PLAN_FEATURES[planCode]`
- Layered with per-dealership override fetched from `dealership_features` (existing hook)
- Cache: 5 minutes (matches existing `useFeature`)
- Realtime: invalidates on `subscriptions` table change (existing channel)

**Backwards compat note:** existing `useFeature(featureCode)` callers need to be reviewed. Run `gitnexus_impact` before changing the contract. If extending in place is safe, fold plan baseline into `useFeature`; otherwise add `useFeatureGate` as the new authoritative hook and leave `useFeature` deprecated for the override-only contract.

### `<LockedBadge size="sm" | "md" | "lg" />`

Pure visual primitive — 🔒 icon (Lucide) in 3 sizes:
- `sm` (12px) — inline next to text in tab labels / sidebar items
- `md` (20px) — on tab-level lock cards
- `lg` (48px) — on full-page lock cards

Single color token: `text-amber-600` (matches existing alert styling). No animation, no pulse.

### `<FeatureLock feature="module.tasks" variant="full" | "tab" | "widget">`

Wrapping component. Reads `useFeatureGate(feature)`:
- `allowed` → renders children
- `!allowed` → renders the lock screen (variant-sized) with the feature's title, description (from `FEATURE_LABELS`), and a CTA button to `/planuri?highlight=<feature>`

Variants control layout density:
- `full` — large card, centered icon, used on URL-direct gated routes
- `tab` — medium card, used inside detail-page tab content
- `widget` — compact card, used inside dashboard widgets

### Loading behavior

While `useSubscriptionStatus` is loading, `<FeatureLock>` shows a skeleton placeholder, NOT the locked state (false-positive lock during load would be confusing). Once loaded, snaps to the correct state.

## Integration points (5 locations)

### 1. Sidebar nav (`src/components/layout/Sidebar*.tsx`)

Modify the nav-item map to include `feature?: FeatureKey` per entry. Items where `useFeatureGate(item.feature).allowed === false` render with `<LockedBadge size="sm" />` next to the label, reduced opacity, and click navigates to `/planuri?highlight=<feature>` instead of the module route.

### 2. Route guard (App.tsx or wrapping `<ProtectedRoute>`)

Each route entry for a gated module is wrapped in a new `<FeatureGuard feature="module.X">`. If `allowed=false`, redirect to `/planuri?highlight=X` with a one-line toast: *"X este în planul Y."*

Existing subscription state guards (Layer 1) wrap this. Order: auth → subscription state → feature gate → page.

### 3. Detail-page tabs (`useDetailPageTabs` + each page's tab config)

Each tab config gets an optional `feature?: FeatureKey` field. The tab strip renders all tabs (with `<LockedBadge size="sm" />` on locked ones) but the tab CONTENT is wrapped in `<FeatureLock variant="tab" feature={...}>`.

Touched files (estimated):
- `src/pages/customers/CustomerDetailsPage.tsx`
- `src/pages/cars/CarDetailsPage.tsx`
- `src/pages/sales/SaleDetailPage.tsx`
- `src/pages/test-drives/TestDriveDetailPage.tsx`
- `src/pages/documents/DocumentDetailPage.tsx`
- `src/pages/service/ServiceOrderDetailPage.tsx`
- `src/pages/pipeline/DealDetailPage.tsx`

Verify exact file list via `find src/pages -name '*Detail*Page.tsx'` at implementation start.

### 4. Acasă (Dashboard) widgets

Widgets that display data from gated modules ("Sarcini recente", "Test drive viitoare", "Conversații nedeschise") are wrapped in `<FeatureLock variant="widget" feature={...}>`. Replace the widget content with a compact lock card for unauthorized plans.

### 5. Activity log filter

Activity feeds (on Customer/Car/Sale/etc. detail pages) show entries from multiple modules. Filter out entries where the entry's origin module is gated for the current user. Reason: avoid broken references ("X a creat o sarcină" when user can't see sarcina).

Implementation: extend the activity-log query to include a `WHERE origin_module = ANY(allowed_modules)` clause computed from `useFeatureGate`. Or filter client-side as a simple pass.

History note: entries are never deleted; they reappear after upgrade.

## Upgrade UX

### `/planuri` page enhancements

When a user lands on `/planuri` with a `highlight` query param (canonical feature key, e.g. `?highlight=module.tasks`):
- Visually mark the plan that minimally unlocks the feature (border + small "Recomandat pentru tine" tag)
- Under that plan, render an arrow/label next to the requested feature: *"← Funcția pe care ai cerut-o"*
- If no `highlight` param, page renders normally

Existing `/planuri` page already lists plans (from `pricing/PricingPage.tsx`); we add the highlight logic without restructuring.

### Lock card content rules

- 🔒 icon (size by variant)
- Title: `{FEATURE_LABELS[key].title} este în planul {minPlan}`
- Description: `{FEATURE_LABELS[key].description}`
- Single primary CTA: `Vezi planurile →` → `/planuri?highlight=<feature-key>` (canonical key, e.g. `module.tasks`)
- No timers, no urgency text, no dark patterns

### Toast (on RPC-blocked action)

Bottom-right toast (existing `useToast` infra), 7s duration:
- 🔒 *"Această acțiune necesită planul {minPlan}."*
- Action button: *Upgradează* → `/planuri?highlight={key}`

## Testing strategy

### 1. RLS impersonation tests (most important)

For each of the 9 gated modules, write a SQL test using `BEGIN; SET LOCAL role authenticated; SET LOCAL request.jwt.claims = '{"sub":"<silver_user>","role":"authenticated"}'; …; ROLLBACK`:

- Silver SELECT on tasks → 0 rows
- Silver INSERT on tasks → `feature_not_in_plan` exception
- Silver UPDATE on tasks → `feature_not_in_plan` exception
- Gold SELECT/INSERT/UPDATE on tasks → succeed normally
- Repeat for the other 8 gated modules

These are runnable via Supabase MCP `execute_sql` — no browser needed (proven pattern from 2026-05-18 advisors QA).

### 2. Unit tests

- `PLAN_FEATURES['basic']` is empty
- `PLAN_FEATURES['premium']` contains exactly the 6 Gold features
- `PLAN_FEATURES['enterprise']` contains all 9 features
- `useFeatureGate(key)` returns correct `allowed` per plan code (test with mocked `useSubscriptionStatus`)
- `<FeatureLock>` renders skeleton during loading, content when allowed, lock card when not

### 3. End-to-end (Playwright)

One spec per tier (3 specs):
- Silver logs in → opens a customer → tab Sarcini shows lock screen → click `Vezi planurile` → lands on `/planuri?highlight=module.tasks` with Gold plan highlighted and `module.tasks` row marked with the "← Funcția pe care ai cerut-o" indicator
- Gold logs in → opens a customer → tab Sarcini opens normally → can add a task
- Platinum logs in → tab Facturi opens normally

### 4. CI drift detection

A small Node script (~30 lines) runs in CI on every PR:
- Reads `src/lib/featurePlans.ts` `PLAN_FEATURES` constant
- Queries `subscription_plans.features` jsonb in the dev DB (Supabase MCP)
- Compares — fails the build if they differ
- Forces every plan-composition change to come with the matching migration

## Rollout plan

Single coordinated deploy (backend + frontend together), staged in 1 day:

1. **Communication (T-48h):** notify the 5 existing dealers in-app and via email: *"Începând cu 2026-05-19, modulele blocate de plan vor reflecta abonamentul ales. Datele tale rămân intacte."*

2. **Migrations applied via Supabase MCP `apply_migration`** (a few seconds total):
   - `2026XXXX_plan_gating_helper_fn.sql` — `dealership_has_feature` + indexes
   - `2026XXXX_plan_gating_seed_features.sql` — populate `feature_definitions` + `subscription_plans.features`
   - `2026XXXX_plan_gating_rls.sql` — DO block adding RLS predicates on 9 tables
   - `2026XXXX_plan_gating_rpc_guards.sql` — guards on existing RPCs

3. **Frontend deployed via Vercel** in the same time window:
   - `src/lib/featurePlans.ts` + hook + components + integration points
   - Updated `/planuri` page

4. **Post-deploy verification** (≤15 min): run all 9 RLS impersonation tests on prod, confirm all green.

5. **In-app banner** on Acasă for affected users for 1 week: *"Planul tău: Silver. Modulele Sarcini, Test Drive, Documente etc. sunt în Gold. [Vezi planurile]"*. Dismissable.

## Rollback plan

Granular per-module rollback:
- Each RLS predicate is **added** as an `AND` to existing policies. A reverse migration (also a DO block) strips the predicate. Existing data immediately re-accessible.
- RPC guards: same — remove the `IF NOT … THEN RAISE EXCEPTION` block.
- Frontend: Vercel instant rollback to prior deploy.

If only one module is problematic, only its predicate is rolled back; other modules stay gated.

## Risks & mitigations

| Risk | Likelihood | Mitigation |
|---|---|---|
| Code/DB feature map drift over time | Med | CI drift checker forces sync in PR |
| RLS predicate added to wrong column (e.g. `dealership_id` doesn't exist on a child table) | Low | Migration walks tables explicitly listed; child tables join up to parent for `dealership_id` if needed; per-table review in PR |
| `STABLE` not honored → per-row eval → query slowdown | Low | Always wrap in `(SELECT …)`. Required indexes added. EXPLAIN ANALYZE on top 3 hot tables post-migration. |
| Edge function with service role bypasses gating | Med | Every edge function audited; explicit `dealership_has_feature` check at start. Stripe webhook excepted. |
| Existing `useFeature` callers break when contract changes | Low | Run `gitnexus_impact` before modifying. Currently `dealership_features` table is empty, so existing callers all return `false` — safe to extend. |
| Downgrade surprises dealers ("my tasks disappeared!") | Med | Communication + `/planuri` page explains downgrade semantics. Lock screen reassures: data is hidden, not deleted. |

## Out of scope

- Stripe `plan_key` ↔ DB `code` naming mismatch (silver/gold/platinum vs basic/premium/enterprise) — tracked separately
- Adding `stripe_price_id` column to `subscription_plans` — tracked separately
- Orphan Stripe products (Starter/Professional/Business) cleanup — tracked separately
- Auto-trial logic (user picks plan on primkron.ro, no in-app trial)
- Per-feature config beyond on/off (e.g. `maxTasksPerCustomer`) — supported by schema (`dealership_features.config jsonb`) but not used in v1
- Layer 1 (subscription state) gating — already shipped per 2026-03-22 spec

## Timeline

| Phase | Effort | Day |
|---|---|---|
| Migration: helper fn + indexes + seed | 1 day | Day 1 |
| Migration: RLS predicates + RPC guards on 9 modules | 1 day | Day 2 |
| Frontend: hook + components + sidebar + route guard | 1 day | Day 3 |
| Frontend: detail-page tabs + dashboard widgets + activity filter | 1 day | Day 4 |
| `/planuri` highlight + lock UX polish | 0.5 day | Day 5 AM |
| Tests (impersonation + unit + Playwright) + drift checker | 1 day | Day 5 PM + Day 6 AM |
| QA + coordinated deploy + post-deploy verification | 0.5 day | Day 6 PM |
| **Total** | **~6 working days** | |

## Implementation discipline (per project standards)

- **GitNexus mandatory** ([[feedback-gitnexus-mandatory]]):
  - `mcp__gitnexus__impact` before any semantic change (signature, interface, exported behavior)
  - `mcp__gitnexus__detect_changes` before every commit
  - Specifically: before modifying `useFeature` hook contract, before changing RLS policy expressions, before extending `useDetailPageTabs` config
- **Vertical development:** one slice per PR, verify (typecheck + vitest + RLS impersonation test) → commit → next slice. No batching.
- **Commit author email:** `stanoiloren20@gmail.com` (Vercel deploy requirement, [[feedback-git-commit-author-email]])
- **Migration path:** Supabase MCP `apply_migration` primary, Management API curl as fallback ([[reference-supabase-mgmt-api-sql]])
- **Type check:** `npm run typecheck` (NOT `npx tsc --noEmit`)
- **Test command:** `npx vitest run`
- **Romanian UI text**

## Approval

- Plan tier map: approved 2026-05-18
- Architecture (Approach C, hybrid): approved 2026-05-18
- Server-side enforcement (3 layers + perf): approved 2026-05-18
- Frontend gating (hook + components): approved 2026-05-18 ("daca este secured, da")
- Integration points (5 locations): approved 2026-05-18
- Upgrade UX (lock card + `/planuri` highlight): approved 2026-05-18
- Testing + rollout + rollback: approved 2026-05-18
- **Implementation start:** 2026-05-19
