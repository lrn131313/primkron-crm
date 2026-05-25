# Plan Tier Gating — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gate 9 modules (Test Drive, Documente, Sarcini, Mesaje, Vânzări, Service, Facturi, Automatizări, Integrări) per plan tier (Silver/Gold/Platinum), with server-side enforcement, padlock UX, and clean upgrade flow.

**Architecture:** Approach C — typed code source of truth (`src/lib/featurePlans.ts`) + DB seeded from it + RLS/RPC/edge-fn enforcement via `dealership_has_feature(dealership_id, feature_code)` SQL helper. Per-dealership exceptions via existing `dealership_features` table. Frontend uses a single `useFeatureGate(key)` hook + `<LockedBadge>` and `<FeatureLock>` components. **Spec:** `docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md`.

**Tech Stack:** React 18, Vite, TypeScript, TailwindCSS, shadcn/ui, TanStack Query v5, React Router v6, Supabase (Postgres + RLS + RPCs + Edge Functions), Vitest, Playwright.

**Discipline:**
- **Vertical development.** One slice → typecheck + vitest + relevant verification → commit → next. No batching.
- **GitNexus mandatory.** `impact` before semantic changes (hooks, RLS, RPC signatures, tab configs). `detect_changes` before every commit.
- **`/review-all` mandatory** on slices 3, 4, 5, 6, 8.
- **Feature branch:** all work on `feat/plan-tier-gating`. Merge to main at end (Slice 11). Coordinated deploy.
- **Commit author email:** `stanoiloren20@gmail.com` (pass `-c user.email=...`).

---

## Slice 0 — Pre-flight (gitnexus impact + branch setup)

**Files:**
- Document: `docs/superpowers/plans/2026-05-19-plan-tier-gating-slice0-impact.md` (decision record)

- [ ] **Step 1: Create feature branch**

```bash
git checkout -b feat/plan-tier-gating
git status
```
Expected: `On branch feat/plan-tier-gating`, clean working tree.

- [ ] **Step 2: Run impact analysis on existing `useFeature` hook**

```
mcp__gitnexus__impact({ target: "useFeature", direction: "upstream" })
```
Expected: list of callers (likely 0 production callers since `dealership_features` table is empty, but verify).

- [ ] **Step 3: Run context on `useFeature`**

```
mcp__gitnexus__context({ name: "useFeature" })
```
Expected: 360° view — sibling hooks (`useDealershipFeatures`, `useFeatureDefinitions`), callers, callees.

- [ ] **Step 4: Decision record**

Create `docs/superpowers/plans/2026-05-19-plan-tier-gating-slice0-impact.md` with:
- Number of `useFeature` callers
- Decision: **extend in place** (if 0-2 callers, low risk) OR **add `useFeatureGate` as new authoritative hook + leave `useFeature` deprecated** (if 3+ callers).

If extending: callers will gain plan-baseline awareness automatically — verify their existing semantics still hold (they expect `false` until override exists; new behavior: `true` if plan grants OR override).

- [ ] **Step 5: Commit decision record**

```bash
git add docs/superpowers/plans/2026-05-19-plan-tier-gating-slice0-impact.md
git -c user.email=stanoiloren20@gmail.com commit -m "docs(plans): slice 0 impact analysis on useFeature"
```

---

## Slice 1 — Backend foundation: helper function + indexes + seed

**Files:**
- Create: `supabase/migrations/20260519120000_plan_gating_helper_fn.sql`
- Create: `supabase/migrations/20260519120100_plan_gating_indexes.sql`
- Create: `supabase/migrations/20260519120200_plan_gating_seed_features.sql`

### Task 1.1: Create `dealership_has_feature` helper

- [ ] **Step 1: Write migration file**

```sql
-- supabase/migrations/20260519120000_plan_gating_helper_fn.sql
--
-- Plan tier gating — helper function.
-- Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md
--
-- Returns true if the dealership's CURRENT plan grants the feature,
-- OR if there's an explicit dealership_features override flipping it on.
-- Returns false otherwise (including: no subscription, inactive subscription,
-- override explicitly false, null inputs).
--
-- SECURITY INVOKER on purpose: RLS on subscriptions / dealership_features
-- filters naturally. Passing another tenant's dealership_id returns 0 rows
-- → feature denied. No INV-54 leak path.

CREATE OR REPLACE FUNCTION public.dealership_has_feature(
  p_dealership_id uuid,
  p_feature_code text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_override boolean;
  v_features jsonb;
BEGIN
  IF p_dealership_id IS NULL OR p_feature_code IS NULL THEN
    RETURN false;
  END IF;

  -- 1) Per-dealership override beats plan baseline
  SELECT enabled INTO v_override
    FROM public.dealership_features
   WHERE dealership_id = p_dealership_id
     AND feature_code = p_feature_code
   LIMIT 1;
  IF v_override IS NOT NULL THEN
    RETURN v_override;
  END IF;

  -- 2) Plan baseline (jsonb array on subscription_plans.features)
  SELECT sp.features INTO v_features
    FROM public.subscriptions s
    JOIN public.subscription_plans sp ON sp.id = s.plan_id
   WHERE s.dealership_id = p_dealership_id
     AND s.status IN ('trial','active','grace','suspended')
   ORDER BY s.created_at DESC
   LIMIT 1;

  IF v_features IS NULL THEN
    RETURN false;
  END IF;

  RETURN v_features ? p_feature_code;
END $$;

REVOKE EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) TO authenticated;

COMMENT ON FUNCTION public.dealership_has_feature(uuid, text) IS
  'Plan tier gating — returns true iff dealership''s active plan grants the feature OR override flips it on. See docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md';
```

- [ ] **Step 2: Apply migration via Supabase MCP**

```
mcp__supabase__apply_migration({
  name: "20260519120000_plan_gating_helper_fn",
  query: <contents of file>
})
```

Expected: applied without error.

- [ ] **Step 3: Verify function exists and basic null safety**

```
mcp__supabase__execute_sql({
  query: "SELECT public.dealership_has_feature(NULL, 'module.tasks') AS null_dealership,
                 public.dealership_has_feature('00000000-0000-0000-0000-000000000000'::uuid, NULL) AS null_feature,
                 public.dealership_has_feature('00000000-0000-0000-0000-000000000000'::uuid, 'module.tasks') AS nonexistent_dealership;"
})
```

Expected: all three return `false`.

### Task 1.2: Add required indexes

- [ ] **Step 1: Write migration**

```sql
-- supabase/migrations/20260519120100_plan_gating_indexes.sql
--
-- Indexes required by dealership_has_feature() for InitPlan-fast lookup.
-- Both are tiny tables today but will be hit ONCE per query × many queries.

-- 1) dealership_features lookup by (dealership_id, feature_code)
--    May already be unique constraint; create only if absent.
CREATE UNIQUE INDEX IF NOT EXISTS dealership_features_dealership_code_uniq
  ON public.dealership_features (dealership_id, feature_code);

-- 2) subscriptions lookup by (dealership_id, status, created_at DESC) for
--    the active-row pick. Partial index on the 4 "active" states.
CREATE INDEX IF NOT EXISTS subscriptions_active_by_dealership_idx
  ON public.subscriptions (dealership_id, created_at DESC)
  WHERE status IN ('trial','active','grace','suspended');
```

- [ ] **Step 2: Apply migration**

```
mcp__supabase__apply_migration({
  name: "20260519120100_plan_gating_indexes",
  query: <contents>
})
```

- [ ] **Step 3: Verify indexes**

```
mcp__supabase__execute_sql({
  query: "SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename IN ('dealership_features','subscriptions') AND indexname IN ('dealership_features_dealership_code_uniq','subscriptions_active_by_dealership_idx');"
})
```

Expected: 2 rows.

### Task 1.3: Seed `feature_definitions` + populate `subscription_plans.features`

- [ ] **Step 1: Write migration**

```sql
-- supabase/migrations/20260519120200_plan_gating_seed_features.sql
--
-- Seed the 9 gated FeatureKey rows into feature_definitions (catalog)
-- and populate subscription_plans.features (jsonb arrays) with the
-- plan tier map. THIS IS THE SOURCE-OF-TRUTH SYNC TARGET for the
-- src/lib/featurePlans.ts code constant — drift checker (Slice 10)
-- validates the two stay aligned.

-- 1) feature_definitions catalog (9 rows)
INSERT INTO public.feature_definitions (code, name, description, category)
VALUES
  ('module.test_drive',  'Test Drive',   'Programare și gestionare test drive-uri',          'module'),
  ('module.documents',   'Documente',    'Generare contracte cu semnătură electronică',      'module'),
  ('module.tasks',       'Sarcini',      'Organizează echipa cu sarcini, atribuire, termene','module'),
  ('module.messages',    'Mesaje',       'Chat intern între membrii dealership-ului',        'module'),
  ('module.sales',       'Vânzări',      'Închide vânzări, gestionează ciclul complet',      'module'),
  ('module.service',     'Service',      'Atelier auto: comenzi, parcuri, status',           'module'),
  ('module.invoices',    'Facturi',      'Emitere și gestionare facturi fiscale',            'module'),
  ('module.automations', 'Automatizări', 'Reguli automate între module',                     'module'),
  ('module.integrations','Integrări',    'Conectare cu servicii externe',                    'module')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    category = EXCLUDED.category;

-- 2) Populate subscription_plans.features with the plan tier map.
--    Silver (basic) = [] (no gated module unlocked)
--    Gold (premium) = 6 Gold features
--    Platinum (enterprise) = 6 Gold + 3 Platinum features

UPDATE public.subscription_plans
   SET features = '[]'::jsonb
 WHERE code = 'basic';

UPDATE public.subscription_plans
   SET features = jsonb_build_array(
     'module.test_drive','module.documents','module.tasks',
     'module.messages','module.sales','module.service'
   )
 WHERE code = 'premium';

UPDATE public.subscription_plans
   SET features = jsonb_build_array(
     'module.test_drive','module.documents','module.tasks',
     'module.messages','module.sales','module.service',
     'module.invoices','module.automations','module.integrations'
   )
 WHERE code = 'enterprise';
```

- [ ] **Step 2: Apply migration**

```
mcp__supabase__apply_migration({
  name: "20260519120200_plan_gating_seed_features",
  query: <contents>
})
```

- [ ] **Step 3: Verify catalog + plan rows**

```
mcp__supabase__execute_sql({
  query: "SELECT code, jsonb_array_length(features) AS feature_count, features FROM public.subscription_plans ORDER BY price_ron;"
})
```

Expected:
- basic → feature_count = 0
- premium → feature_count = 6
- enterprise → feature_count = 9

```
mcp__supabase__execute_sql({
  query: "SELECT count(*) AS catalog_count FROM public.feature_definitions WHERE code LIKE 'module.%';"
})
```

Expected: 9.

### Task 1.4: SQL impersonation verification

- [ ] **Step 1: Helper returns correct values for each plan**

Pick three test users from existing data (verified 2026-05-18):
- Owner Silver: pick any owner whose subscription is on `basic` (query first to find)
- Owner Gold: any on `premium`
- Owner Platinum: any on `enterprise`

```
mcp__supabase__execute_sql({
  query: "SELECT s.dealership_id, sp.code AS plan_code, p.id AS owner_id
            FROM public.subscriptions s
            JOIN public.subscription_plans sp ON sp.id = s.plan_id
            JOIN public.profiles p ON p.dealership_id = s.dealership_id
           WHERE s.status IN ('trial','active','grace','suspended')
           ORDER BY sp.code;"
})
```

Pick one user per plan. Then for each, impersonate and verify:

```sql
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"<owner-id>","role":"authenticated"}';
SELECT
  public.dealership_has_feature('<dealership-id>'::uuid, 'module.tasks')   AS tasks,
  public.dealership_has_feature('<dealership-id>'::uuid, 'module.sales')   AS sales,
  public.dealership_has_feature('<dealership-id>'::uuid, 'module.invoices') AS invoices;
ROLLBACK;
```

Expected:
- basic plan: all false
- premium plan: tasks=true, sales=true, invoices=false
- enterprise plan: all true

- [ ] **Step 2: Cross-tenant leak test**

Impersonate Owner A (dealership_id = A), call helper with Owner B's dealership_id. Should return false (RLS on subscriptions filters: no row visible → null features → false).

```sql
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"<owner_A_id>","role":"authenticated"}';
SELECT public.dealership_has_feature('<owner_B_dealership_id>'::uuid, 'module.tasks') AS cross_tenant_leak;
ROLLBACK;
```

Expected: `false` (whether or not Owner B has the feature).

### Task 1.5: Commit

- [ ] **Step 1: gitnexus detect_changes**

```
mcp__gitnexus__detect_changes()
```

Expected: 3 new migration files; no semantic code changes (only SQL).

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/20260519120000_plan_gating_helper_fn.sql \
        supabase/migrations/20260519120100_plan_gating_indexes.sql \
        supabase/migrations/20260519120200_plan_gating_seed_features.sql
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 1 — dealership_has_feature helper + indexes + seed

Adds dealership_has_feature(uuid, text) SQL helper (SECURITY INVOKER,
STABLE), required indexes for fast lookup, and populates the 9-key
feature_definitions catalog + subscription_plans.features for the
3 tiers (Silver/Gold/Platinum).

System is dormant: helper exists but is not yet called from any RLS
policy, RPC, or edge function. App behavior unchanged.

Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md
Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 1)"
```

---

## Slice 2 — Frontend foundation: typed catalog + hook + components

**Files:**
- Create: `src/lib/featurePlans.ts`
- Create or Modify: `src/hooks/useFeatureGate.ts` (or `src/hooks/useFeature.ts` — per Slice 0 decision)
- Create: `src/components/feature/LockedBadge.tsx`
- Create: `src/components/feature/FeatureLock.tsx`
- Create: `src/lib/__tests__/featurePlans.test.ts`
- Create: `src/hooks/__tests__/useFeatureGate.test.tsx`

### Task 2.1: Typed catalog (`src/lib/featurePlans.ts`)

- [ ] **Step 1: Write the file**

```ts
// src/lib/featurePlans.ts
//
// Plan tier gating — typed source of truth.
// Mirrored in DB via migration 20260519120200_plan_gating_seed_features.sql.
// Drift checker (Slice 10) keeps the two in sync.
//
// Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md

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
  'module.test_drive',
  'module.documents',
  'module.tasks',
  'module.messages',
  'module.sales',
  'module.service',
];

const enterpriseExtras: FeatureKey[] = [
  'module.invoices',
  'module.automations',
  'module.integrations',
];

export const PLAN_FEATURES: Record<PlanCode, readonly FeatureKey[]> = {
  basic: [],
  premium: premiumExtras,
  enterprise: [...premiumExtras, ...enterpriseExtras],
};

export const FEATURE_LABELS: Record<
  FeatureKey,
  { title: string; description: string; minPlan: 'Gold' | 'Platinum' }
> = {
  'module.test_drive':   { title: 'Test Drive',   description: 'Programare și gestionare test drive-uri.',          minPlan: 'Gold' },
  'module.documents':    { title: 'Documente',    description: 'Generare contracte cu semnătură electronică.',     minPlan: 'Gold' },
  'module.tasks':        { title: 'Sarcini',      description: 'Organizează echipa cu sarcini, atribuire, termene.', minPlan: 'Gold' },
  'module.messages':     { title: 'Mesaje',       description: 'Chat intern între membrii dealership-ului.',        minPlan: 'Gold' },
  'module.sales':        { title: 'Vânzări',      description: 'Închide vânzări, gestionează ciclul complet.',      minPlan: 'Gold' },
  'module.service':      { title: 'Service',      description: 'Atelier auto: comenzi, piese, status.',             minPlan: 'Gold' },
  'module.invoices':     { title: 'Facturi',      description: 'Emitere și gestionare facturi fiscale.',            minPlan: 'Platinum' },
  'module.automations':  { title: 'Automatizări', description: 'Reguli automate între module.',                     minPlan: 'Platinum' },
  'module.integrations': { title: 'Integrări',    description: 'Conectare cu servicii externe.',                    minPlan: 'Platinum' },
};

export function planGrantsFeature(plan: PlanCode | null | undefined, key: FeatureKey): boolean {
  if (!plan) return false;
  return PLAN_FEATURES[plan].includes(key);
}
```

- [ ] **Step 2: Unit tests**

```ts
// src/lib/__tests__/featurePlans.test.ts
import { describe, it, expect } from 'vitest';
import { PLAN_FEATURES, FEATURE_LABELS, planGrantsFeature } from '../featurePlans';

describe('PLAN_FEATURES', () => {
  it('basic plan has zero gated features', () => {
    expect(PLAN_FEATURES.basic).toEqual([]);
  });
  it('premium plan has exactly 6 features', () => {
    expect(PLAN_FEATURES.premium).toHaveLength(6);
  });
  it('enterprise plan has all 9 features', () => {
    expect(PLAN_FEATURES.enterprise).toHaveLength(9);
  });
  it('enterprise is a superset of premium', () => {
    for (const f of PLAN_FEATURES.premium) {
      expect(PLAN_FEATURES.enterprise).toContain(f);
    }
  });
});

describe('FEATURE_LABELS', () => {
  it('has a label entry for every FeatureKey', () => {
    for (const f of PLAN_FEATURES.enterprise) {
      expect(FEATURE_LABELS[f]).toBeDefined();
      expect(FEATURE_LABELS[f].title.length).toBeGreaterThan(0);
      expect(FEATURE_LABELS[f].description.length).toBeGreaterThan(0);
    }
  });
});

describe('planGrantsFeature', () => {
  it('returns false for null plan', () => {
    expect(planGrantsFeature(null, 'module.tasks')).toBe(false);
  });
  it('returns false for basic + any gated feature', () => {
    expect(planGrantsFeature('basic', 'module.tasks')).toBe(false);
  });
  it('returns true for premium + Gold feature', () => {
    expect(planGrantsFeature('premium', 'module.tasks')).toBe(true);
  });
  it('returns false for premium + Platinum feature', () => {
    expect(planGrantsFeature('premium', 'module.invoices')).toBe(false);
  });
  it('returns true for enterprise + any feature', () => {
    expect(planGrantsFeature('enterprise', 'module.invoices')).toBe(true);
  });
});
```

- [ ] **Step 3: Run tests**

```bash
npx vitest run src/lib/__tests__/featurePlans.test.ts
```

Expected: all green.

### Task 2.2: `useFeatureGate` hook

Path depends on Slice 0 decision:
- **If extending `useFeature`:** modify `src/hooks/useFeature.ts` to consult plan baseline. Keep `useFeature` name. Update callers if any expect strict override-only contract.
- **If new hook:** create `src/hooks/useFeatureGate.ts`. Leave `useFeature` deprecated (file-level JSDoc note).

Below assumes **new hook** (safer default). Adapt steps if extending.

- [ ] **Step 1: Write hook**

```ts
// src/hooks/useFeatureGate.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { useSubscriptionStatus } from './useSubscriptionStatus';
import {
  type FeatureKey,
  type PlanCode,
  FEATURE_LABELS,
  planGrantsFeature,
} from '@/lib/featurePlans';

export type FeatureGateResult = {
  allowed: boolean;
  reason: 'allowed' | 'plan_required' | 'loading' | 'no_subscription';
  minPlan?: 'Gold' | 'Platinum';
  isLoading: boolean;
};

export function useFeatureGate(key: FeatureKey): FeatureGateResult {
  const { dealershipId, role } = useAuth();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();

  // saas_admin bypass — same convention as useFeature + useSubscriptionStatus
  const isAdmin = role === 'saas_admin';

  const { data: override, isLoading: overrideLoading } = useQuery({
    queryKey: ['dealership-feature-override', dealershipId, key],
    queryFn: async () => {
      if (!dealershipId) return null;
      const { data, error } = await supabase
        .from('dealership_features')
        .select('enabled')
        .eq('dealership_id', dealershipId)
        .eq('feature_code', key)
        .maybeSingle();
      if (error) {
        console.error(`useFeatureGate: override fetch failed for ${key}`, error);
        return null;
      }
      return data?.enabled ?? null;
    },
    enabled: !!dealershipId && !isAdmin,
    staleTime: 5 * 60_000,
  });

  if (isAdmin) {
    return { allowed: true, reason: 'allowed', isLoading: false };
  }

  if (subLoading || overrideLoading) {
    return { allowed: false, reason: 'loading', isLoading: true };
  }

  // Override beats baseline
  if (override !== null && override !== undefined) {
    return {
      allowed: override,
      reason: override ? 'allowed' : 'plan_required',
      minPlan: FEATURE_LABELS[key].minPlan,
      isLoading: false,
    };
  }

  if (!subscription || !subscription.planCode) {
    return { allowed: false, reason: 'no_subscription', isLoading: false };
  }

  const allowed = planGrantsFeature(subscription.planCode as PlanCode, key);
  return {
    allowed,
    reason: allowed ? 'allowed' : 'plan_required',
    minPlan: FEATURE_LABELS[key].minPlan,
    isLoading: false,
  };
}
```

- [ ] **Step 2: Unit tests**

```tsx
// src/hooks/__tests__/useFeatureGate.test.tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFeatureGate } from '../useFeatureGate';

vi.mock('../useAuth', () => ({
  useAuth: () => ({ dealershipId: 'd1', role: 'owner' }),
}));

const mockSubscription = vi.fn();
vi.mock('../useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => mockSubscription(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    }),
  },
}));

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useFeatureGate', () => {
  beforeEach(() => { mockSubscription.mockReset(); });

  it('denies when plan is basic and feature is module.tasks', async () => {
    mockSubscription.mockReturnValue({ data: { planCode: 'basic' }, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.reason).toBe('plan_required');
    expect(result.current.minPlan).toBe('Gold');
  });

  it('allows when plan is premium and feature is module.tasks', async () => {
    mockSubscription.mockReturnValue({ data: { planCode: 'premium' }, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(true);
  });

  it('denies premium for Platinum-only feature', async () => {
    mockSubscription.mockReturnValue({ data: { planCode: 'premium' }, isLoading: false, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.invoices'), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.allowed).toBe(false);
    expect(result.current.minPlan).toBe('Platinum');
  });

  it('returns loading while subscription is loading', () => {
    mockSubscription.mockReturnValue({ data: null, isLoading: true, refetch: vi.fn() });
    const { result } = renderHook(() => useFeatureGate('module.tasks'), { wrapper: wrap() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.reason).toBe('loading');
  });
});
```

- [ ] **Step 3: Run tests**

```bash
npx vitest run src/hooks/__tests__/useFeatureGate.test.tsx
```

Expected: all 4 green.

### Task 2.3: `<LockedBadge>` component

- [ ] **Step 1: Write component**

```tsx
// src/components/feature/LockedBadge.tsx
import { Lock } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LockedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_PX = { sm: 12, md: 20, lg: 48 } as const;

export function LockedBadge({ size = 'sm', className }: LockedBadgeProps) {
  const px = SIZE_PX[size];
  return (
    <Lock
      aria-label="Funcție blocată"
      className={cn('text-amber-600 shrink-0', className)}
      size={px}
      strokeWidth={2}
    />
  );
}
```

- [ ] **Step 2: Commit progress (Slice 2 not yet complete; intermediate commit OK if branch policy allows)**

Skip — wait for Slice 2 final commit.

### Task 2.4: `<FeatureLock>` wrapper

- [ ] **Step 1: Write component**

```tsx
// src/components/feature/FeatureLock.tsx
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { type FeatureKey, FEATURE_LABELS } from '@/lib/featurePlans';
import { LockedBadge } from './LockedBadge';

interface FeatureLockProps {
  feature: FeatureKey;
  variant?: 'full' | 'tab' | 'widget';
  children: ReactNode;
}

export function FeatureLock({ feature, variant = 'tab', children }: FeatureLockProps) {
  const { allowed, isLoading, minPlan } = useFeatureGate(feature);
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Skeleton className="h-32 w-full max-w-md" />
      </div>
    );
  }

  if (allowed) return <>{children}</>;

  const label = FEATURE_LABELS[feature];
  const padY = variant === 'full' ? 'py-16' : variant === 'tab' ? 'py-10' : 'py-4';
  const iconSize = variant === 'widget' ? 'sm' : variant === 'tab' ? 'md' : 'lg';
  const titleSize = variant === 'widget' ? 'text-sm font-medium' : 'text-lg font-semibold';
  const descSize = variant === 'widget' ? 'text-xs' : 'text-sm';

  const onCta = () => navigate(`/planuri?highlight=${encodeURIComponent(feature)}`);

  return (
    <div className={`flex flex-col items-center justify-center text-center ${padY} px-4 gap-3`}>
      <LockedBadge size={iconSize} />
      <div>
        <h3 className={titleSize}>
          {label.title} este în planul {minPlan ?? label.minPlan}
        </h3>
        <p className={`text-muted-foreground mt-1 ${descSize} max-w-md`}>{label.description}</p>
      </div>
      <Button onClick={onCta} size={variant === 'widget' ? 'sm' : 'default'}>
        Vezi planurile →
      </Button>
    </div>
  );
}
```

### Task 2.5: Wire-up sanity check + commit

- [ ] **Step 1: Typecheck**

```bash
npm run typecheck
```

Expected: zero errors.

- [ ] **Step 2: Full vitest**

```bash
npx vitest run
```

Expected: all green, including 2 new test files.

- [ ] **Step 3: gitnexus detect_changes**

```
mcp__gitnexus__detect_changes()
```

- [ ] **Step 4: Commit**

```bash
git add src/lib/featurePlans.ts src/lib/__tests__/featurePlans.test.ts \
        src/hooks/useFeatureGate.ts src/hooks/__tests__/useFeatureGate.test.tsx \
        src/components/feature/LockedBadge.tsx src/components/feature/FeatureLock.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 2 — typed feature catalog + useFeatureGate + lock components

- src/lib/featurePlans.ts: FeatureKey union, PLAN_FEATURES map, FEATURE_LABELS
- src/hooks/useFeatureGate.ts: plan + override resolution hook
- src/components/feature/LockedBadge.tsx: padlock icon primitive (sm/md/lg)
- src/components/feature/FeatureLock.tsx: full/tab/widget lock-screen wrapper

System still dormant — components exist but not wired to any UI yet.
20 unit tests added, all green.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 2)"
```

---

## Slice 3 — Sidebar nav + route guard

**Files:**
- Modify: `src/components/layout/AppSidebar*.tsx` (or whatever holds the nav-item map; locate via grep)
- Create: `src/components/feature/FeatureGuard.tsx`
- Modify: `src/App.tsx`

### Task 3.1: Locate sidebar nav source

- [ ] **Step 1: Find the nav item definition**

```bash
grep -rln "to=\"/sarcini\"\|to=\"/test-drive\"" src/components/layout 2>/dev/null
```

Expected: 1-2 files. Note the file path for next step.

### Task 3.2: Add `feature` to nav-item map + render badge

- [ ] **Step 1: Read the file to understand current shape**

```bash
# Use Read tool on the path found in 3.1
```

- [ ] **Step 2: Add optional `feature?: FeatureKey` to the nav-item type and to each gated entry**

Map (edit in place):
- `/test-drive` → `feature: 'module.test_drive'`
- `/documente` → `feature: 'module.documents'`
- `/sarcini` → `feature: 'module.tasks'`
- `/mesaje` → `feature: 'module.messages'`
- `/vanzari` → `feature: 'module.sales'`
- `/service` → `feature: 'module.service'`
- `/facturi` → `feature: 'module.invoices'`
- `/automatizari` → `feature: 'module.automations'`
- `/integrari` → `feature: 'module.integrations'`

- [ ] **Step 3: In the nav item renderer, call `useFeatureGate(item.feature)` when feature is present**

If `!allowed`:
- Render `<LockedBadge size="sm" />` next to label
- Add `opacity-60` to row
- Override the `to` prop to navigate to `/planuri?highlight=<feature>` instead

Show code patch concretely once file is read.

### Task 3.3: `<FeatureGuard>` route wrapper

- [ ] **Step 1: Write component**

```tsx
// src/components/feature/FeatureGuard.tsx
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useFeatureGate } from '@/hooks/useFeatureGate';
import { type FeatureKey } from '@/lib/featurePlans';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';
import { FEATURE_LABELS } from '@/lib/featurePlans';

export function FeatureGuard({
  feature,
  children,
}: { feature: FeatureKey; children: ReactNode }) {
  const { allowed, isLoading, minPlan } = useFeatureGate(feature);
  const { toast } = useToast();
  const denied = !isLoading && !allowed;

  useEffect(() => {
    if (denied) {
      const label = FEATURE_LABELS[feature];
      toast({
        title: `${label.title} este în planul ${minPlan ?? label.minPlan}`,
        description: 'Te-am redirecționat la pagina cu planuri.',
      });
    }
  }, [denied, feature, minPlan, toast]);

  if (isLoading) return null; // ProtectedRoute / SubscriptionGate already show skeleton
  if (!allowed) return <Navigate to={`/planuri?highlight=${encodeURIComponent(feature)}`} replace />;
  return <>{children}</>;
}
```

### Task 3.4: Wrap the 9 gated routes in `App.tsx`

- [ ] **Step 1: Locate routes**

```bash
grep -nE 'path="/(test-drive|documente|sarcini|mesaje|vanzari|service|facturi|automatizari|integrari)"' src/App.tsx
```

Expected: ~9-12 matches (some routes have nested paths).

- [ ] **Step 2: Run gitnexus impact on App.tsx**

```
mcp__gitnexus__impact({ target: "App", direction: "upstream" })
```

(Should be small — App is the root; mostly verifies we aren't breaking imports.)

- [ ] **Step 3: Wrap each gated route group with `<FeatureGuard feature="module.X">`**

For each Route element matching a gated path, wrap the `element` prop:

```tsx
// Before
<Route path="/sarcini" element={<TasksPage />} />

// After
<Route path="/sarcini" element={<FeatureGuard feature="module.tasks"><TasksPage /></FeatureGuard>} />
```

Apply to all variants (`/sarcini`, `/sarcini/nou`, `/sarcini/:id/editare`).

### Task 3.5: Verify

- [ ] **Step 1: Typecheck**

```bash
npm run typecheck
```

Expected: zero errors.

- [ ] **Step 2: Vitest**

```bash
npx vitest run
```

Expected: all green.

- [ ] **Step 3: Manual browser verification (Brave DevTools MCP)**

Since system is still dormant on backend (no RLS gating), Silver user CAN see data. Verify UX layer only:
- Start dev server (`npm run dev`).
- Log in as Silver-plan user.
- Sidebar: 9 gated entries show 🔒 + opacity-60.
- Click sidebar Sarcini → navigates to `/planuri?highlight=module.tasks` (not `/sarcini`).
- Type `/sarcini` directly in URL → redirects to `/planuri?highlight=module.tasks` with toast.

- [ ] **Step 4: `/review-all` on this slice (semantic — touches routing)**

```
/review-all
```

Address any blocking findings. Re-run if changes made.

### Task 3.6: Commit

- [ ] **Step 1: gitnexus detect_changes**

- [ ] **Step 2: Commit**

```bash
git add src/components/feature/FeatureGuard.tsx \
        src/components/layout/<sidebar-file>.tsx \
        src/App.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 3 — sidebar padlocks + route guard

- Adds optional feature key to 9 sidebar entries; renders LockedBadge
  and opacity-60 when feature is locked
- Sidebar click on locked entry navigates to /planuri?highlight=<key>
- New <FeatureGuard> wraps 9 gated routes; denial redirects to /planuri
  with Romanian toast

Backend still dormant (no RLS). UI gating only — bypassable until Slice 5.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 3)"
```

---

## Slice 4 — Detail-page tab gating

**Files:**
- Modify: `src/hooks/useDetailPageTabs.ts` (or wherever the tab config type lives — locate first)
- Modify: 7 detail-page tab configs (Customer, Car, Sale, Test Drive, Document, Service Order, Deal)

### Task 4.1: gitnexus impact on `useDetailPageTabs`

- [ ] **Step 1: Run impact**

```
mcp__gitnexus__impact({ target: "useDetailPageTabs", direction: "upstream" })
```

- [ ] **Step 2: Read consumers** — verify expected blast radius (the 7 detail pages above + possibly admin pages).

### Task 4.2: Extend tab config type

- [ ] **Step 1: Read current type definition** — find the interface for a tab config entry.

- [ ] **Step 2: Add optional field**

```ts
// Add to the tab config interface
feature?: FeatureKey;
```

- [ ] **Step 3: In the tab strip component, render LockedBadge next to labels for tabs whose feature is locked**

Use the same `useFeatureGate(tab.feature)` pattern. When `!allowed`, render `<LockedBadge size="sm" />` after the label, and add `opacity-60` to the trigger.

- [ ] **Step 4: In the tab content area, wrap content in `<FeatureLock feature={activeTab.feature} variant="tab">`**

Only when `activeTab.feature` is set. The active-tab content already lazy-renders, so this just inserts the wrapper.

### Task 4.3: Customer detail page tab config

- [ ] **Step 1: Locate file**

```bash
grep -rln "useCustomerDetailPageHeader\|CustomerDetailsPage" src/pages/customers src/features 2>/dev/null
```

- [ ] **Step 2: Map tab → feature**

For each tab in customer detail config:
- Profil, Info, Vehicule, Activitate, Note → no feature (always-on)
- Sarcini → `feature: 'module.tasks'`
- Test drive → `feature: 'module.test_drive'`
- Documente → `feature: 'module.documents'`
- Vânzări → `feature: 'module.sales'`
- Mesaje → `feature: 'module.messages'`

- [ ] **Step 3: Apply mapping**

Edit the tab config array — add `feature: '...'` per entry.

### Task 4.4: Car detail page tab config

- [ ] **Step 1: Locate file** (`src/pages/cars/CarDetailsPage.tsx` per memory).

- [ ] **Step 2: Map**

- Detalii, Imagini, Documente proprii, Note → no feature
- Test drive → `'module.test_drive'`
- Vânzare → `'module.sales'`
- Contracte → `'module.documents'` (if shown)
- Sarcini → `'module.tasks'` (if shown)

- [ ] **Step 3: Apply.**

### Task 4.5-4.8: Repeat for Sale / Test Drive / Document / Service / Deal detail pages

- [ ] **Step 4.5:** SaleDetailPage tab config (gated tabs: Documente, Facturi, Sarcini, Mesaje).
- [ ] **Step 4.6:** TestDriveDetailPage tab config (gated tabs: Sarcini, Documente).
- [ ] **Step 4.7:** DocumentDetailPage tab config (typically all tabs already require module.documents to even reach the page, but tabs within may gate Sarcini, Mesaje).
- [ ] **Step 4.8:** ServiceOrderDetailPage tab config (Sarcini, Documente, Mesaje gated).
- [ ] **Step 4.9:** DealDetailPage tab config (Sarcini, Test drive, Documente, Mesaje, Vânzări).

For each: same pattern — locate, map, apply.

### Task 4.10: Verify

- [ ] **Step 1: Typecheck + vitest**

```bash
npm run typecheck && npx vitest run
```

- [ ] **Step 2: Browser verify** each detail page on Silver:
  - Open a Customer → see Sarcini 🔒, Test drive 🔒, Documente 🔒, Vânzări 🔒, Mesaje 🔒.
  - Click Sarcini tab → shows lock card with "Sarcinile sunt în planul Gold" + button → /planuri.
  - Repeat for Car, Sale, Test Drive, Document, Service, Deal detail pages.

- [ ] **Step 3: `/review-all`** on this slice (semantic — touches 7 detail pages + shared tab hook).

### Task 4.11: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 4 — detail-page tab padlocks + lock screens

- Extends useDetailPageTabs tab config with optional feature key
- Tab strip renders LockedBadge + opacity-60 when locked
- Tab content wrapped in <FeatureLock variant=\"tab\"> per active tab feature
- Mapped feature keys across 7 detail pages: Customer, Car, Sale, Test
  Drive, Document, Service Order, Deal

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 4)"
```

---

## Slice 5 — Backend gating activation: RLS predicates

**Files:**
- Create: `supabase/migrations/20260520120000_plan_gating_rls_predicates.sql`

### Task 5.1: Discover gated table list

- [ ] **Step 1: List tables with `dealership_id` column**

```
mcp__supabase__execute_sql({
  query: "SELECT table_name FROM information_schema.columns
           WHERE column_name='dealership_id' AND table_schema='public'
           ORDER BY table_name;"
})
```

- [ ] **Step 2: Cross-reference with module ownership** (write a small Markdown table inline; commit it with the migration as a comment header).

Example: `tasks → module.tasks`, `task_assignments → module.tasks`, `test_drives → module.test_drive`, `contracts → module.documents`, `contract_documents → module.documents`, `contract_versions → module.documents`, `messages → module.messages`, `conversations → module.messages`, `sales → module.sales`, `payment_records → module.sales`, `sale_status_transitions → module.sales`, `service_orders → module.service`, `service_lines → module.service`, `invoices → module.invoices`, `invoice_lines → module.invoices`, **plus** any automations / integrations tables found.

For child tables without `dealership_id`, the predicate joins up: `(SELECT public.dealership_has_feature((SELECT s.dealership_id FROM sales s WHERE s.id = payment_records.sale_id), 'module.sales'))`. Document this per-table in the migration's header comment.

### Task 5.2: Write the migration

- [ ] **Step 1: Generate predicate-addition migration**

```sql
-- supabase/migrations/20260520120000_plan_gating_rls_predicates.sql
--
-- Plan tier gating — add feature-check AND clause to RLS policies on the
-- 9 gated modules' tables (and direct children). Idempotent on re-run
-- (uses string-search to avoid double-appending).
--
-- Wraps in (SELECT ...) for InitPlan hoist (PERF-1 pattern).
-- Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md

DO $$
DECLARE
  r record;
  q text;
  w text;
  has_q boolean;
  has_w boolean;
  table_feature text;
  module_map jsonb := jsonb_build_object(
    'tasks',                  'module.tasks',
    'task_assignments',       'module.tasks',
    'test_drives',            'module.test_drive',
    'test_drive_documents',   'module.test_drive',
    'contracts',              'module.documents',
    'contract_documents',     'module.documents',
    'contract_versions',      'module.documents',
    'messages',               'module.messages',
    'conversations',          'module.messages',
    'sales',                  'module.sales',
    'payment_records',        'module.sales',
    'sale_status_transitions','module.sales',
    'service_orders',         'module.service',
    'service_lines',          'module.service',
    'invoices',               'module.invoices',
    'invoice_lines',          'module.invoices'
    -- automations / integrations tables added after Task 5.1 discovery
  );
BEGIN
  FOR r IN
    SELECT pol.polname, c.relname AS tbl, pol.polrelid,
           pol.polqual, pol.polwithcheck
      FROM pg_policy pol
      JOIN pg_class c ON c.oid = pol.polrelid
     WHERE c.relnamespace = 'public'::regnamespace
       AND c.relname = ANY(ARRAY(SELECT jsonb_object_keys(module_map)))
  LOOP
    table_feature := module_map ->> r.tbl;
    IF table_feature IS NULL THEN CONTINUE; END IF;

    has_q := r.polqual IS NOT NULL;
    has_w := r.polwithcheck IS NOT NULL;

    IF has_q THEN
      q := pg_get_expr(r.polqual, r.polrelid);
      IF q !~ ('dealership_has_feature\(.+''' || table_feature || ''')') THEN
        q := '(' || q || ') AND (SELECT public.dealership_has_feature(' ||
             r.tbl || '.dealership_id, ' || quote_literal(table_feature) || '))';
      END IF;
    END IF;

    IF has_w THEN
      w := pg_get_expr(r.polwithcheck, r.polrelid);
      IF w !~ ('dealership_has_feature\(.+''' || table_feature || ''')') THEN
        w := '(' || w || ') AND (SELECT public.dealership_has_feature(' ||
             r.tbl || '.dealership_id, ' || quote_literal(table_feature) || '))';
      END IF;
    END IF;

    IF has_q AND has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s) WITH CHECK (%s)',
                     r.polname, r.tbl, q, w);
    ELSIF has_q THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', r.polname, r.tbl, q);
    ELSIF has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I WITH CHECK (%s)', r.polname, r.tbl, w);
    END IF;
  END LOOP;
END $$;
```

**Note on child tables without `dealership_id`:** The DO block above assumes the table has its own `dealership_id` column. For child tables that don't (verify via the discovery query), write a SEPARATE static `ALTER POLICY` block manually with the join expression. Discover during Task 5.1 and add either to the `module_map` (if dealership_id exists) or as manual overrides at the end of this migration.

### Task 5.3: Apply migration via Supabase MCP

```
mcp__supabase__apply_migration({
  name: "20260520120000_plan_gating_rls_predicates",
  query: <contents>
})
```

### Task 5.4: SQL impersonation verification (per-module matrix)

For each of the 9 modules, test 3 plans × {SELECT, INSERT-blocked, UPDATE-blocked}. Use the same impersonation pattern from 2026-05-18 QA.

**Pattern for SELECT (per plan + module):**

```sql
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"<owner_X_id>","role":"authenticated"}';
SELECT count(*) AS row_count FROM public.tasks;
ROLLBACK;
```

Expected:
- basic plan: 0 (gated)
- premium plan: >0 (allowed)
- enterprise plan: >0 (allowed)

**Pattern for INSERT (per plan + module):**

```sql
BEGIN;
SET LOCAL role authenticated;
SET LOCAL request.jwt.claims = '{"sub":"<owner_X_id>","role":"authenticated"}';
INSERT INTO public.tasks (...) VALUES (...);
ROLLBACK;
```

Expected:
- basic plan: error 42501 (insufficient privilege) — WITH CHECK fails on the AND predicate
- premium plan: succeeds
- enterprise plan: succeeds

Run the matrix for all 9 modules. Document results in `docs/superpowers/plans/2026-05-19-plan-tier-gating-slice5-verification.md`.

### Task 5.5: `/review-all` (security-critical)

```
/review-all
```

This is the most security-critical slice. Address every finding.

### Task 5.6: Commit

```bash
git add supabase/migrations/20260520120000_plan_gating_rls_predicates.sql \
        docs/superpowers/plans/2026-05-19-plan-tier-gating-slice5-verification.md
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 5 — RLS predicates on 9 gated tables

DO-block walks pg_policy and appends AND (SELECT
public.dealership_has_feature(<table>.dealership_id, 'module.<key>'))
to USING/WITH CHECK for each policy on the 9 gated tables + children.

Idempotent (skips policies already containing the predicate).
Wrapped in (SELECT ...) for InitPlan hoist (PERF-1 pattern).

Per-plan-per-module verification matrix: see slice5-verification.md.

⚠ This slice activates backend gating. Frontend slices 3+4 must be on
main / branch HEAD before this is deployed to production, otherwise
Silver/Gold users see empty pages without explanation.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 5)"
```

---

## Slice 6 — Backend gating: RPC guards

**Files:**
- Create: `supabase/migrations/20260520130000_plan_gating_rpc_guards.sql`

### Task 6.1: Discover mutating RPCs touching gated tables

- [ ] **Step 1: List candidate RPCs**

```
mcp__supabase__execute_sql({
  query: "SELECT proname, prosecdef AS is_security_definer
            FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
           WHERE n.nspname='public'
             AND proname ~ '^(create_|update_|delete_|change_|cancel_|approve_|finalize_|generate_|send_)'
           ORDER BY proname;"
})
```

- [ ] **Step 2: Filter** to those that mutate the 9 gated tables. Cross-reference with the module map. Capture the list in `docs/superpowers/plans/2026-05-19-plan-tier-gating-slice6-rpc-list.md`.

### Task 6.2: Write guard migration

- [ ] **Step 1: For each RPC, prepend the guard**

```sql
-- supabase/migrations/20260520130000_plan_gating_rpc_guards.sql
--
-- Plan tier gating — RPC guards (defense-in-depth).
-- SECURITY DEFINER RPCs bypass RLS; without an explicit feature check
-- inside, they are a hole.
--
-- Pattern per RPC: insert
--   IF NOT public.dealership_has_feature(v_dealership_id, 'module.<key>') THEN
--     RAISE EXCEPTION 'feature_not_in_plan' USING HINT = 'module.<key>';
--   END IF;
-- at the TOP of the function body (after dealership_id is resolved).

-- Example for change_sale_status:
CREATE OR REPLACE FUNCTION public.change_sale_status(...)
RETURNS ... AS $$
DECLARE
  v_dealership_id uuid;
BEGIN
  -- Resolve dealership_id (existing code)
  SELECT dealership_id INTO v_dealership_id FROM sales WHERE id = p_sale_id;

  -- NEW guard
  IF NOT public.dealership_has_feature(v_dealership_id, 'module.sales') THEN
    RAISE EXCEPTION 'feature_not_in_plan' USING HINT = 'module.sales';
  END IF;

  -- ... rest of existing body
END $$;
```

Repeat for every RPC in the list. **Each RPC's full body must be reproduced** (CREATE OR REPLACE requires complete definition). Pull current definitions via `pg_get_functiondef(p.oid)`.

- [ ] **Step 2: For each RPC body retrieved**, splice the guard line in at the right point and add the modified version to the migration.

### Task 6.3: Apply migration

```
mcp__supabase__apply_migration({
  name: "20260520130000_plan_gating_rpc_guards",
  query: <contents>
})
```

### Task 6.4: Verify each RPC guards correctly

For each RPC in the list, impersonate basic + premium + enterprise users and call the RPC. Basic should get `feature_not_in_plan` exception; others should succeed (or fail for unrelated reasons).

### Task 6.5: Map error to user-friendly toast

- [ ] **Step 1: Extend `src/lib/translateDbError.ts`** (or equivalent) to recognize the `feature_not_in_plan` error and return:

```ts
{
  type: 'feature_not_in_plan',
  featureKey: <parsed from HINT>,
  toastMessage: `Această acțiune necesită planul ${minPlan}. Vezi planurile →`,
}
```

- [ ] **Step 2: Toast surface** — the existing toast component already handles this once `translateDbError` returns the right shape. Add a unit test for the parse logic.

### Task 6.6: `/review-all`

```
/review-all
```

### Task 6.7: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 6 — RPC guards + error toast

- Adds dealership_has_feature() guard at the top of every mutating
  SECURITY DEFINER RPC touching a gated table. Raises feature_not_in_plan
  with HINT=module.<key> when blocked.
- translateDbError recognizes the exception and surfaces Romanian toast
  with [Vezi planurile] CTA → /planuri?highlight=<key>.

Defense-in-depth complement to Slice 5 RLS gates.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 6)"
```

---

## Slice 7 — Edge function gating

**Files:**
- Modify: every `supabase/functions/<name>/index.ts` that touches a gated table

### Task 7.1: Audit edge functions

- [ ] **Step 1: List functions and inspect**

```
mcp__supabase__list_edge_functions()
```

- [ ] **Step 2: For each function, identify whether it touches a gated table.** Skip Stripe webhook (operates pre-subscription).

### Task 7.2: Add feature check to each

- [ ] **Step 1: Pattern**

```ts
// Inside the edge function handler, after dealership_id is resolved:
const { data: hasFeature, error: featureErr } = await supabase.rpc('dealership_has_feature', {
  p_dealership_id: dealershipId,
  p_feature_code: 'module.documents',
});
if (featureErr || !hasFeature) {
  return new Response(JSON.stringify({ error: 'feature_not_in_plan', feature: 'module.documents' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  });
}
```

- [ ] **Step 2: Apply to each function** in the audited list.

### Task 7.3: Deploy edge functions

```
mcp__supabase__deploy_edge_function({ name: <each>, files: [...] })
```

### Task 7.4: Test by calling each function as a basic-plan user — should return 403.

### Task 7.5: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 7 — edge function feature checks

Adds explicit dealership_has_feature() check at the top of every edge
function touching a gated table. Returns 403 with feature_not_in_plan
when locked. Stripe webhook excepted.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 7)"
```

---

## Slice 8 — Dashboard widgets + activity-log filter

**Files:**
- Modify: `src/pages/Dashboard.tsx` (or wherever widgets compose)
- Modify: activity-log query / component (locate via grep on `activity_log`)

### Task 8.1: Identify gated widgets

- [ ] **Step 1: Grep** dashboard for widget components referencing tasks / test drives / messages / sales.

### Task 8.2: Wrap each widget with `<FeatureLock variant="widget">`

For each gated widget:

```tsx
<FeatureLock feature="module.tasks" variant="widget">
  <RecentTasksWidget />
</FeatureLock>
```

### Task 8.3: Activity-log filter

- [ ] **Step 1: Locate the activity-log query**

```bash
grep -rln "activity_log\|useActivityLog" src/ 2>/dev/null
```

- [ ] **Step 2: Add a client-side filter** based on the user's feature set:

```ts
const allowedModules = useAllowedModules(); // new convenience hook
const filtered = entries.filter((e) => !e.origin_module || allowedModules.has(e.origin_module));
```

`useAllowedModules` returns a `Set<FeatureKey>` derived from the user's plan + overrides.

### Task 8.4: Verify in browser (Silver) — widgets show lock cards; activity feed has no entries from gated modules.

### Task 8.5: `/review-all`

### Task 8.6: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 8 — dashboard widgets + activity filter

- Gated dashboard widgets (Sarcini recente, Test drive viitoare, etc.)
  wrapped in <FeatureLock variant=\"widget\">
- Activity-log entries from gated modules filtered out of the feed
- New useAllowedModules() convenience hook

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 8)"
```

---

## Slice 9 — /planuri highlight UX

**Files:**
- Modify: `src/pages/pricing/PricingPage.tsx`

### Task 9.1: Read `?highlight=` param

- [ ] **Step 1: Pattern**

```tsx
import { useSearchParams } from 'react-router-dom';
import { FEATURE_LABELS, type FeatureKey } from '@/lib/featurePlans';

const [params] = useSearchParams();
const highlight = params.get('highlight') as FeatureKey | null;
const highlightedPlan = highlight ? FEATURE_LABELS[highlight].minPlan : null;
```

### Task 9.2: Visual highlight

- [ ] **Step 1:** On the matching plan card (Gold or Platinum), add a border-amber-600 ring and a tag "Recomandat pentru tine".
- [ ] **Step 2:** Inside the plan's feature list, find the row matching `highlight` and add a small marker: `← Funcția pe care ai cerut-o` in amber.

### Task 9.3: Verify in browser

- [ ] **Step 1:** From Silver login, click locked Sarcini in sidebar → land on `/planuri?highlight=module.tasks` → Gold card highlighted + Sarcini row marked.
- [ ] **Step 2:** Repeat with `module.invoices` → Platinum card highlighted.

### Task 9.4: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 9 — /planuri highlight via ?highlight=<feature>

Reads canonical feature key from query param; visually highlights the
minimum plan that unlocks it + marks the specific feature row.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 9)"
```

---

## Slice 10 — Playwright tests + drift checker CI

**Files:**
- Create: `playwright/tests/plan-gating.spec.ts`
- Create: `scripts/check-feature-drift.ts`
- Modify: `.github/workflows/<ci>.yml` (or `package.json` script)

### Task 10.1: Playwright spec

- [ ] **Step 1: Write spec**

```ts
// playwright/tests/plan-gating.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Plan tier gating', () => {
  test('Silver user sees padlocks + lock screen + redirect to /planuri', async ({ page }) => {
    await page.goto('/');
    // Log in as Silver test user (env var SILVER_TEST_EMAIL / PASSWORD)
    await page.fill('input[type=email]', process.env.SILVER_TEST_EMAIL!);
    await page.fill('input[type=password]', process.env.SILVER_TEST_PASSWORD!);
    await page.click('button:has-text("Autentificare")');
    await page.waitForURL('**/dashboard');

    // Sidebar has padlocks
    await expect(page.locator('nav a:has-text("Sarcini") [aria-label="Funcție blocată"]')).toBeVisible();

    // Open a customer; tab Sarcini is locked
    await page.click('nav a:has-text("Clienți")');
    await page.click('table a:first-child');  // any customer
    await expect(page.locator('[role=tab]:has-text("Sarcini") [aria-label="Funcție blocată"]')).toBeVisible();

    // Click the locked tab; lock screen appears
    await page.click('[role=tab]:has-text("Sarcini")');
    await expect(page.locator('text=Sarcinile sunt în planul Gold')).toBeVisible();

    // CTA navigates to /planuri with highlight
    await page.click('text=Vezi planurile');
    await expect(page).toHaveURL(/\/planuri\?highlight=module\.tasks/);
    await expect(page.locator('[data-plan="premium"]')).toHaveClass(/ring-amber/);
  });

  test('Gold user can access Sarcini normally', async ({ page }) => {
    // ... similar but expects no padlock + actual task list
  });

  test('Platinum user can access Facturi normally', async ({ page }) => {
    // ... similar for invoices
  });
});
```

- [ ] **Step 2: Run Playwright**

```bash
npx playwright test playwright/tests/plan-gating.spec.ts
```

Expected: all 3 green.

### Task 10.2: Drift checker

- [ ] **Step 1: Script**

```ts
// scripts/check-feature-drift.ts
//
// Compares src/lib/featurePlans.ts PLAN_FEATURES to
// subscription_plans.features in the live DB. Fails CI if they diverge.

import { createClient } from '@supabase/supabase-js';
import { PLAN_FEATURES } from '../src/lib/featurePlans';

const url = process.env.SUPABASE_URL!;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(url, key);

async function main() {
  const { data, error } = await supabase
    .from('subscription_plans')
    .select('code, features');
  if (error) throw error;

  let drift = false;
  for (const row of data ?? []) {
    const code = row.code as keyof typeof PLAN_FEATURES;
    const expected = [...PLAN_FEATURES[code]].sort();
    const actual = ([...(row.features ?? [])] as string[]).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      console.error(`DRIFT on plan "${code}":`);
      console.error('  code expects:', expected);
      console.error('  db has:      ', actual);
      drift = true;
    }
  }
  if (drift) process.exit(1);
  console.log('No drift between PLAN_FEATURES and subscription_plans.features');
}

main().catch((e) => { console.error(e); process.exit(2); });
```

- [ ] **Step 2: Add npm script**

```json
// package.json scripts:
"check:feature-drift": "tsx scripts/check-feature-drift.ts"
```

- [ ] **Step 3: Wire into CI** — append to `.github/workflows/<existing>.yml` after lint/test step:

```yaml
- name: Check feature drift
  env:
    SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
    SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
  run: npm run check:feature-drift
```

- [ ] **Step 4: Run locally** to verify

```bash
npm run check:feature-drift
```

Expected: "No drift" message.

### Task 10.3: Commit

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "feat(gating): slice 10 — Playwright tests + drift checker CI

- 3 Playwright specs (Silver/Gold/Platinum) cover sidebar padlocks,
  detail-page tab gating, lock screen, /planuri highlight
- scripts/check-feature-drift.ts compares PLAN_FEATURES code constant
  vs subscription_plans.features DB rows; fails CI on divergence
- npm script + CI step wired

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 10)"
```

---

## Slice 11 — Final QA + coordinated deploy

### Task 11.1: Branch-level final QA

- [ ] **Step 1: Full local pipeline**

```bash
npm run typecheck && npx vitest run && npx playwright test
```

Expected: all green.

- [ ] **Step 2: Re-run advisors**

```
mcp__supabase__get_advisors({ type: "security" })
mcp__supabase__get_advisors({ type: "performance" })
```

Compare counts to pre-Slice-1 baseline (current: 229 security / 211 performance). Expected delta: net-neutral or slight increase in `multiple_permissive_policies` (we may add policies); confirm no new ERROR/CRIT findings.

### Task 11.2: Communication to existing dealers (48h prior)

- [ ] **Step 1: Draft email** in `docs/superpowers/plans/2026-05-19-plan-tier-gating-comms.md`:
  - Subject: "Actualizare CRM: alinierea modulelor cu planul tău"
  - Body: explain that locking activates on <date>; data is preserved on downgrade; locked modules will show 🔒 + upgrade CTA; questions to <support>.
- [ ] **Step 2: Send via Resend** to the 5 existing dealer owner emails.

### Task 11.3: Merge to main + deploy

- [ ] **Step 1: gitnexus detect_changes on the whole branch**

```
mcp__gitnexus__detect_changes({ scope: "compare", base_ref: "main" })
```

- [ ] **Step 2: Merge**

```bash
git checkout main
git merge feat/plan-tier-gating
git push origin main
```

(Or via PR if branch protection requires; merge after review.)

- [ ] **Step 3: Migrations run in production via Supabase MCP `apply_migration`** — already applied during slices 1, 5, 6. Verify final state:

```
mcp__supabase__list_migrations()
```

- [ ] **Step 4: Frontend deploys via Vercel** automatically on `main` push.

### Task 11.4: Post-deploy verification on production

- [ ] **Step 1: Re-run the 9-module RLS impersonation matrix** on prod (same as Task 5.4 but against production users).

- [ ] **Step 2: Browser smoke test** with one Silver, one Gold, one Platinum dealer account:
  - Each sees correct sidebar + tabs.
  - Lock screens work.
  - `/planuri?highlight=module.X` highlights right plan.

- [ ] **Step 3: Monitor Sentry + Supabase logs** for 1 hour for any spike in `feature_not_in_plan` exceptions beyond expected.

### Task 11.5: In-app banner for affected users (1 week)

- [ ] **Step 1: Add a dismissable banner** on `/dashboard` that shows for `basic` and `premium` plans:

> 🔒 *Planul tău: Silver. Modulele Sarcini, Test Drive, Documente, Mesaje, Vânzări, Service sunt incluse în Gold și Platinum.* **[Vezi planurile]**

(Variant for Gold: omits Sarcini/etc.; mentions Facturi/Automatizări/Integrări in Platinum.)

Dismiss persists in `localStorage` for 7 days.

- [ ] **Step 2: Commit + deploy.**

### Task 11.6: Close the loop

- [ ] **Step 1: Update memory** — mark `project-plan-tier-gating-2026-05-19` as SHIPPED with deploy date and final commit hash.

- [ ] **Step 2: Update MEMORY.md index** — move the entry from "TODO mâine" to "Status" with ✅ SHIPPED marker.

- [ ] **Step 3: Final commit** on main with the SHIPPED memory entry:

```bash
git -c user.email=stanoiloren20@gmail.com commit -m "chore(gating): slice 11 — shipped, deployed, verified

All 11 slices complete. Plan tier gating live in production for 3 plans
(Silver/Gold/Platinum) across 9 gated modules. Post-deploy verification
matrix green. Memory updated.

Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 11)"
```

---

## Self-review checklist

### Spec coverage

| Spec section | Tasks |
|---|---|
| Plan tier map | Task 1.3 (DB seed) + Task 2.1 (code constant) |
| Feature catalog (9 keys) | Task 1.3 + 2.1 |
| Architecture — Approach C | Slices 1+2 |
| SQL helper function (Layer 1) | Task 1.1 |
| RLS predicate (Layer 2) | Slice 5 |
| RPC guards (Layer 3) | Slice 6 |
| Edge function checks | Slice 7 |
| Performance (STABLE + InitPlan + indexes) | Task 1.1 (STABLE) + Task 1.2 (indexes) + Task 5.2 (SELECT wrap) |
| Downgrade semantics | Communicated in Task 11.2 + banner Task 11.5 |
| Error surfacing | Task 6.5 |
| `useFeatureGate` hook | Task 2.2 |
| `<LockedBadge>` | Task 2.3 |
| `<FeatureLock>` | Task 2.4 |
| Sidebar | Slice 3 |
| Route guard | Slice 3 |
| Detail-page tabs (5 pages explicitly + 2 implied) | Slice 4 |
| Dashboard widgets | Slice 8 |
| Activity log filter | Slice 8 |
| `/planuri` highlight | Slice 9 |
| Lock card UX rules | Task 2.4 |
| Toast on RPC-blocked action | Task 6.5 |
| RLS impersonation tests | Task 1.4 + Task 5.4 + Task 11.4 |
| Unit tests | Task 2.1 + 2.2 |
| Playwright tests | Task 10.1 |
| CI drift detection | Task 10.2 |
| Rollout (coordinated) | Slice 11 |
| Rollback plan | (covered by per-slice migrations being additive — easy to reverse) |
| GitNexus discipline | Pre-flight Slice 0 + impact calls in slices 3, 4 |
| `/review-all` discipline | Slices 3, 4, 5, 6, 8 |

### Type consistency

- `FeatureKey` union: 9 entries, consistent across spec + plan + DB seed
- `PlanCode` type: `'basic' | 'premium' | 'enterprise'`, consistent
- `FEATURE_LABELS`: keys are all 9 FeatureKey values; consistent across spec + plan
- Hook return type `FeatureGateResult` defined in Task 2.2, used consistently

### Open items deliberately deferred (not gaps)

- Stripe `plan_key` ↔ DB `code` reconciliation — out of scope (separate spec)
- `stripe_price_id` column on `subscription_plans` — out of scope
- Orphan Stripe products cleanup — out of scope
- Trial logic — handled on primkron.ro, not in this CRM
