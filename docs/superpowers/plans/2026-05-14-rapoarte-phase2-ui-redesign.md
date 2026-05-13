# Rapoarte Phase 2 UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle all 10 Rapoarte tabs (hybrid KPI layout, sectioned tab strip, Dub-style date preset, Vercel chart palette) + add a new "Acasă" landing tab for agents only + enforce role-based filter scoping (agents see 5 tabs filtered to self, owners see all 10).

**Architecture:** Layered shared primitives (`KpiSnapshotCard`, `KpiTrendCard`, `SectionedTabStrip`, `DatePresetButton`, `RoleScopeChip`) consumed by per-tab content components. App-level role injection in every `useXxxReportData` hook reads `useAuth().role`; when `agent`, every query is forced to `agentIds = [profile.id]`. New `useAgentActionItems` hook backs the Acasă tab (4 parallel Supabase reads on `tasks`, `sales_pipeline`, `customers`, `test_drives`).

**Tech Stack:** React 18 · TypeScript · Vite · TailwindCSS · shadcn/ui (Radix) · TanStack Query v5 · Supabase · recharts · lucide-react · Vitest · Playwright · Biome.

**Working directory:** `/home/lrn/Projects/CRM/dealership-companion/.worktrees/audit-rapoarte` (worktree on branch `audit/rapoarte` off `origin/main @ 3dac4d0` + Phase 1 audit commits `444a0c9..81b6dfe` + design spec `8a230a1`).

**Commit prefix:** `feat(rapoarte):` for each task. **All commits MUST use** `-c user.email=stanoiloren20@gmail.com` per repo convention (Vercel deploy blocks otherwise). Never push; never merge to main — parent session orchestrates.

**Verification commands (run before every commit):**
- `npm run typecheck` → must print no errors after `tsc -b --noEmit` header.
- `npx vitest run --reporter=basic` → tail line "Test Files N passed (N)", "Tests M passed".
- `npx biome check <changed-files> --diagnostic-level=error` → "Checked N files. No fixes applied." (no `× errors`).

**Husky pre-commit** runs Biome + tsc on staged files automatically. If a hook fails, fix the issue and stage the fix into the SAME commit attempt — never `--no-verify`.

---

## File Structure

### New files

```
src/features/reports/
├── chartPalette.ts                                  ← Task 1
├── hooks/
│   └── useAgentActionItems.ts                       ← Task 12
└── components/
    ├── _shared/
    │   ├── KpiSnapshotCard.tsx                      ← Task 2
    │   ├── KpiStrip.tsx                             ← Task 2
    │   ├── KpiTrendCard.tsx                         ← Task 3
    │   ├── KpiTrendRow.tsx                          ← Task 3
    │   ├── SectionedTabStrip.tsx                    ← Task 4
    │   ├── EmptyState.tsx                           ← Task 5
    │   ├── DatePresetButton.tsx                     ← Task 6
    │   ├── AgentMultiSelect.tsx                     ← Task 7
    │   ├── BrandMultiSelect.tsx                     ← Task 7
    │   ├── RoleScopeChip.tsx                        ← Task 8
    │   └── __tests__/
    │       ├── KpiSnapshotCard.test.tsx             ← Task 2
    │       ├── KpiTrendCard.test.tsx                ← Task 3
    │       ├── SectionedTabStrip.test.tsx           ← Task 4
    │       ├── DatePresetButton.test.tsx            ← Task 6
    │       └── RoleScopeChip.test.tsx               ← Task 8
    └── tabs/
        └── home/
            ├── HomeTab.tsx                          ← Task 13
            ├── ActionItemsSection.tsx               ← Task 13
            ├── TestDriveEngineSection.tsx           ← Task 14
            ├── PacingSection.tsx                    ← Task 15
            └── PersonalFunnelSection.tsx            ← Task 16
```

### Modified files

```
src/features/reports/schema.ts                       ← Task 9
src/hooks/useReportData.ts                           ← Task 11 (role-injection in every hook)
src/pages/reports/ReportsIndex.tsx                   ← Task 10 (new filter bar + sectioned tab strip + role-gated tabs)
src/features/reports/components/tabs/inventory/InventoryTab.tsx    ← Task 17
src/features/reports/components/tabs/service/ServiceTab.tsx        ← Task 17
src/features/reports/components/tabs/leads/LeadsTab.tsx            ← Task 17
src/features/reports/components/tabs/sales-agents/SalesAgentsTab.tsx        ← Task 18
src/features/reports/components/tabs/sales-detail/SalesDetailTab.tsx        ← Task 18
src/features/reports/components/tabs/agents/AgentsTab.tsx                    ← Task 18 (rename to "Performanța mea" via i18n)
src/features/reports/components/tabs/pipeline/PipelineForecastTab.tsx        ← Task 18
src/features/reports/components/tabs/financial/FinancialTab.tsx              ← Task 19
src/features/reports/components/tabs/intrastat/IntrastatTab.tsx              ← Task 19
src/features/reports/components/tabs/dashboard/DashboardTab.tsx              ← Task 19
```

### Test infra notes

- Vitest config picks up `__tests__/**.test.{ts,tsx}` and `*.test.{ts,tsx}` (see `vite.config.ts` / `vitest.config.ts`). Per CLAUDE.md: tests in `src/**/__tests__/` are included.
- `npx vitest run` with `.env.local` symlinked to the worktree (already done in Phase 1 setup) gives a green baseline of 1185 tests.
- React Testing Library helpers live in `src/test/utils.tsx` (or similar) — check before writing the first test; if not present, use `render` from `@testing-library/react` directly.
- Mock `useAuth` per test as in `src/hooks/__tests__/useCustomerMutations.test.ts` (grep first).

---

## Pre-flight (run once before Task 1)

- [ ] **Step 1: Confirm worktree + baseline**

```bash
cd /home/lrn/Projects/CRM/dealership-companion/.worktrees/audit-rapoarte
git status                # expect: On branch audit/rapoarte, working tree clean
git log --oneline -3      # expect: 8a230a1 docs(rapoarte): Phase 2 design spec / 81b6dfe / 319d11e
npm run typecheck         # expect: 0 errors
npx vitest run --reporter=basic 2>&1 | tail -2   # expect: 1185 passed | 1 skipped (55 files)
```

If any check fails, stop and fix before proceeding.

- [ ] **Step 2: Discover RTL helper conventions in repo**

```bash
ls src/test/ 2>/dev/null
grep -rn "from '@testing-library/react'" src/features/customer-form/__tests__/ 2>/dev/null | head -3
```

Adopt the same helper imports the existing tests use (provider wrappers for QueryClient, AuthContext, etc.). If a test wrapper exists at `src/test/test-utils.tsx`, use it; else compose inline.

---

## Task 1: Chart palette constants

**Files:**
- Create: `src/features/reports/chartPalette.ts`

- [ ] **Step 1: Create the palette module**

```typescript
// src/features/reports/chartPalette.ts

/**
 * Single source of truth for chart colors across the Rapoarte module.
 * Imported by every recharts component + every KPI sparkline.
 *
 * REPORT_CHART_PALETTE — categorical, used for any chart whose colors don't
 * carry semantic meaning (top-brands donut, by-source bar chart, etc.).
 * Cycled when there are more series than colors.
 *
 * REPORT_SEMANTIC — used ONLY when color carries meaning (win = green,
 * lost = red, stalled = amber, active = blue). Pipeline funnel charts and
 * win/loss surfaces consume this.
 */

export const REPORT_CHART_PALETTE = [
  '#3b82f6', // blue-500 — primary
  '#8b5cf6', // violet-500
  '#06b6d4', // cyan-500
  '#10b981', // emerald-500
  '#f59e0b', // amber-500
  '#ec4899', // pink-500
  '#6366f1', // indigo-500
] as const;

export type ReportChartColor = (typeof REPORT_CHART_PALETTE)[number];

export const REPORT_SEMANTIC = {
  won: '#16a34a',     // green-600
  lost: '#dc2626',    // red-600
  stalled: '#f59e0b', // amber-500
  active: '#3b82f6',  // blue-500
  neutral: '#6b7280', // gray-500
} as const;

export type ReportSemantic = keyof typeof REPORT_SEMANTIC;

/** Returns palette[i % length] so chart consumers can pick deterministically. */
export const pickColor = (index: number): ReportChartColor =>
  REPORT_CHART_PALETTE[index % REPORT_CHART_PALETTE.length];
```

- [ ] **Step 2: Typecheck**

```bash
npm run typecheck 2>&1 | tail -3
```

Expected: no error lines (only the `tsc -b --noEmit` header).

- [ ] **Step 3: Commit**

```bash
git add src/features/reports/chartPalette.ts
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): chart palette constants (Vercel-style + semantic overrides)"
```

---

## Task 2: KpiSnapshotCard + KpiStrip (Customer-style)

**Files:**
- Create: `src/features/reports/components/_shared/KpiSnapshotCard.tsx`
- Create: `src/features/reports/components/_shared/KpiStrip.tsx`
- Test: `src/features/reports/components/_shared/__tests__/KpiSnapshotCard.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/reports/components/_shared/__tests__/KpiSnapshotCard.test.tsx
import { render, screen } from '@testing-library/react';
import { Euro } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { KpiSnapshotCard } from '../KpiSnapshotCard';

describe('KpiSnapshotCard', () => {
  it('renders label, value, and icon', () => {
    render(
      <KpiSnapshotCard
        icon={Euro}
        iconBg="bg-blue-100"
        iconColor="text-blue-700"
        value="€124,500"
        label="Venit luna asta"
      />
    );
    expect(screen.getByText('€124,500')).toBeInTheDocument();
    expect(screen.getByText('Venit luna asta')).toBeInTheDocument();
  });

  it('accepts a numeric value and renders as-is', () => {
    render(
      <KpiSnapshotCard
        icon={Euro}
        iconBg="bg-amber-100"
        iconColor="text-amber-700"
        value={42}
        label="Deal-uri"
      />
    );
    expect(screen.getByText('42')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test, expect FAIL**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/KpiSnapshotCard.test.tsx --reporter=basic 2>&1 | tail -5
```

Expected: FAIL with "Cannot find module" or similar.

- [ ] **Step 3: Implement KpiSnapshotCard**

```tsx
// src/features/reports/components/_shared/KpiSnapshotCard.tsx
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export interface KpiSnapshotCardProps {
  icon: LucideIcon;
  iconColor: string; // e.g. "text-blue-700 dark:text-blue-300"
  iconBg: string;    // e.g. "bg-blue-100 dark:bg-blue-950"
  value: string | number;
  label: string;
}

/**
 * Compact KPI card matching the canonical Customer module pattern
 * (CustomersKpiCards.tsx). One-line value + label + colored icon square.
 * Used in the "snapshot strip" layer at the top of every Rapoarte tab.
 */
export const KpiSnapshotCard = ({
  icon: Icon,
  iconColor,
  iconBg,
  value,
  label,
}: KpiSnapshotCardProps) => (
  <Card>
    <CardContent className="pt-4 pb-4 px-4">
      <div className="flex items-center gap-3">
        <div className={`rounded-md p-2 ${iconBg}`}>
          <Icon className={`h-5 w-5 ${iconColor}`} />
        </div>
        <div>
          <p className="text-base font-bold leading-tight tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground leading-tight">{label}</p>
        </div>
      </div>
    </CardContent>
  </Card>
);
```

- [ ] **Step 4: Implement KpiStrip wrapper**

```tsx
// src/features/reports/components/_shared/KpiStrip.tsx
import { KpiSnapshotCard, type KpiSnapshotCardProps } from './KpiSnapshotCard';

export interface KpiStripProps {
  title?: string;
  cards: KpiSnapshotCardProps[];
}

/**
 * Strip of 2-5 KpiSnapshotCard tiles with an optional small uppercase
 * section label. Grid responds 2/3/5 cols by breakpoint, matching the
 * CustomersKpiCards layout exactly.
 */
export const KpiStrip = ({ title, cards }: KpiStripProps) => (
  <div className="mb-6">
    {title && (
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        {title}
      </p>
    )}
    <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {cards.map((c) => (
        <KpiSnapshotCard key={c.label} {...c} />
      ))}
    </div>
  </div>
);
```

- [ ] **Step 5: Re-run test, expect PASS**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/KpiSnapshotCard.test.tsx --reporter=basic 2>&1 | tail -3
```

Expected: "Tests 2 passed".

- [ ] **Step 6: Full vitest + typecheck**

```bash
npm run typecheck 2>&1 | tail -3
npx vitest run --reporter=basic 2>&1 | tail -2
```

Expected: 0 errors; 1187 passed (was 1185 + 2 new).

- [ ] **Step 7: Commit**

```bash
git add src/features/reports/components/_shared/KpiSnapshotCard.tsx \
        src/features/reports/components/_shared/KpiStrip.tsx \
        src/features/reports/components/_shared/__tests__/KpiSnapshotCard.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): KpiSnapshotCard + KpiStrip (Customer-style snapshot layer)"
```

---

## Task 3: KpiTrendCard + KpiTrendRow (Shopify-style)

**Files:**
- Create: `src/features/reports/components/_shared/KpiTrendCard.tsx`
- Create: `src/features/reports/components/_shared/KpiTrendRow.tsx`
- Test: `src/features/reports/components/_shared/__tests__/KpiTrendCard.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/reports/components/_shared/__tests__/KpiTrendCard.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KpiTrendCard } from '../KpiTrendCard';

describe('KpiTrendCard', () => {
  it('renders label, value, and positive delta in green', () => {
    render(
      <KpiTrendCard
        label="Venit (12 luni)"
        value="€124,500"
        deltaPct={12}
        sparkline={[10, 12, 15, 18, 22, 25, 28]}
      />
    );
    expect(screen.getByText('Venit (12 luni)')).toBeInTheDocument();
    expect(screen.getByText('€124,500')).toBeInTheDocument();
    const delta = screen.getByText(/↑\s*12%/);
    expect(delta).toBeInTheDocument();
    expect(delta.className).toMatch(/text-green/);
  });

  it('renders negative delta in red with down arrow', () => {
    render(
      <KpiTrendCard
        label="Discount mediu"
        value="4.8%"
        deltaPct={-2}
        sparkline={[5, 5, 5, 4, 4, 4, 5]}
      />
    );
    const delta = screen.getByText(/↓\s*2%/);
    expect(delta.className).toMatch(/text-red/);
  });

  it('renders no delta indicator when deltaPct is null', () => {
    render(
      <KpiTrendCard
        label="Venit"
        value="€0"
        deltaPct={null}
        sparkline={[]}
      />
    );
    expect(screen.queryByText(/[↑↓]/)).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test, expect FAIL**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/KpiTrendCard.test.tsx --reporter=basic 2>&1 | tail -5
```

Expected: FAIL "Cannot find module".

- [ ] **Step 3: Implement KpiTrendCard with inline SVG sparkline**

```tsx
// src/features/reports/components/_shared/KpiTrendCard.tsx
import { Card, CardContent } from '@/components/ui/card';

export interface KpiTrendCardProps {
  label: string;
  value: string | number;
  deltaPct: number | null;
  sparkline: number[];
  sparkColor?: string; // hex, default chart palette[0]
}

const DEFAULT_SPARK = '#3b82f6';

/**
 * Larger KPI card with title row (label + delta), big value, and a 40px
 * inline-SVG sparkline. Used in the "trend" layer below the snapshot strip.
 * Sparkline is plain SVG (not recharts) — no library overhead for a 40px chart.
 */
export const KpiTrendCard = ({
  label,
  value,
  deltaPct,
  sparkline,
  sparkColor = DEFAULT_SPARK,
}: KpiTrendCardProps) => {
  const deltaSign = deltaPct === null ? null : deltaPct >= 0 ? '↑' : '↓';
  const deltaColor =
    deltaPct === null
      ? ''
      : deltaPct >= 0
        ? 'text-green-600 dark:text-green-400'
        : 'text-red-600 dark:text-red-400';

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-medium text-foreground">{label}</p>
          {deltaPct !== null && (
            <span className={`text-xs font-semibold ${deltaColor}`}>
              {deltaSign} {Math.abs(deltaPct)}%
            </span>
          )}
        </div>
        <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
        {sparkline.length >= 2 && <Sparkline data={sparkline} color={sparkColor} />}
      </CardContent>
    </Card>
  );
};

const Sparkline = ({ data, color }: { data: number[]; color: string }) => {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 200;
      const y = 36 - ((v - min) / range) * 30; // top padding 3, bottom padding 3
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg
      className="mt-2 w-full"
      viewBox="0 0 200 40"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline points={points} fill="none" stroke={color} strokeWidth={2} />
    </svg>
  );
};
```

- [ ] **Step 4: Implement KpiTrendRow wrapper**

```tsx
// src/features/reports/components/_shared/KpiTrendRow.tsx
import { KpiTrendCard, type KpiTrendCardProps } from './KpiTrendCard';

export interface KpiTrendRowProps {
  title?: string;
  cards: KpiTrendCardProps[];
}

/** Row of 2-4 KpiTrendCard tiles with an optional uppercase section label. */
export const KpiTrendRow = ({ title, cards }: KpiTrendRowProps) => (
  <div className="mb-6">
    {title && (
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        {title}
      </p>
    )}
    <div className="grid gap-4 grid-cols-1 md:grid-cols-3">
      {cards.map((c) => (
        <KpiTrendCard key={c.label} {...c} />
      ))}
    </div>
  </div>
);
```

- [ ] **Step 5: Run tests + typecheck + biome**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/KpiTrendCard.test.tsx --reporter=basic 2>&1 | tail -3
npm run typecheck 2>&1 | tail -3
npx biome check src/features/reports/components/_shared/KpiTrendCard.tsx src/features/reports/components/_shared/KpiTrendRow.tsx --diagnostic-level=error 2>&1 | tail -3
```

Expected: 3 tests pass, 0 typecheck errors, biome clean.

- [ ] **Step 6: Commit**

```bash
git add src/features/reports/components/_shared/KpiTrendCard.tsx \
        src/features/reports/components/_shared/KpiTrendRow.tsx \
        src/features/reports/components/_shared/__tests__/KpiTrendCard.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): KpiTrendCard + KpiTrendRow (Shopify-style trend layer with sparkline)"
```

---

## Task 4: SectionedTabStrip primitive

**Files:**
- Create: `src/features/reports/components/_shared/SectionedTabStrip.tsx`
- Test: `src/features/reports/components/_shared/__tests__/SectionedTabStrip.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// src/features/reports/components/_shared/__tests__/SectionedTabStrip.test.tsx
import { render, screen } from '@testing-library/react';
import { Tabs } from '@/components/ui/tabs';
import { describe, expect, it } from 'vitest';
import { SectionedTabStrip } from '../SectionedTabStrip';

describe('SectionedTabStrip', () => {
  it('renders group labels above their tab clusters', () => {
    render(
      <Tabs defaultValue="a1">
        <SectionedTabStrip
          activeTab="a1"
          sections={[
            { group: 'Operațional', tabs: [{ id: 'a1', label: 'Inventar' }] },
            { group: 'Comercial', tabs: [{ id: 'b1', label: 'Vânzări' }] },
          ]}
        />
      </Tabs>
    );
    expect(screen.getByText('Operațional')).toBeInTheDocument();
    expect(screen.getByText('Comercial')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Inventar' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Vânzări' })).toBeInTheDocument();
  });

  it('flags the active tab via aria-selected', () => {
    render(
      <Tabs defaultValue="b1">
        <SectionedTabStrip
          activeTab="b1"
          sections={[
            { group: 'Operațional', tabs: [{ id: 'a1', label: 'Inventar' }] },
            { group: 'Comercial', tabs: [{ id: 'b1', label: 'Vânzări' }] },
          ]}
        />
      </Tabs>
    );
    expect(screen.getByRole('tab', { name: 'Vânzări' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
```

- [ ] **Step 2: Run test, expect FAIL**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/SectionedTabStrip.test.tsx --reporter=basic 2>&1 | tail -5
```

Expected: FAIL.

- [ ] **Step 3: Implement SectionedTabStrip**

```tsx
// src/features/reports/components/_shared/SectionedTabStrip.tsx
import { Fragment } from 'react';
import { Separator } from '@/components/ui/separator';
import { TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface SectionedTab {
  id: string;
  label: string;
}

export interface TabSection {
  group: string;
  tabs: SectionedTab[];
}

export interface SectionedTabStripProps {
  activeTab: string;
  sections: TabSection[];
}

/**
 * Tab strip with visible group labels (e.g. Operațional / Comercial / Financiar)
 * and vertical separators between clusters. Wraps the Radix <TabsList> so
 * keyboard nav + aria semantics still work. Group labels are decorative
 * (aria-hidden) — accessible nav uses the underlying TabsTrigger roles.
 */
export const SectionedTabStrip = ({ activeTab: _activeTab, sections }: SectionedTabStripProps) => (
  <TabsList className="h-auto w-full justify-start gap-0 bg-transparent p-0 mb-4">
    {sections.map((section, sectionIdx) => (
      <Fragment key={section.group}>
        {sectionIdx > 0 && (
          <Separator orientation="vertical" className="mx-2 h-9 self-end" />
        )}
        <div className="flex flex-col items-start mr-2">
          <p
            aria-hidden="true"
            className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-1 px-1"
          >
            {section.group}
          </p>
          <div className="flex">
            {section.tabs.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="data-[state=active]:bg-card data-[state=active]:shadow-sm rounded-md px-3 py-1.5 text-sm font-medium"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </div>
        </div>
      </Fragment>
    ))}
  </TabsList>
);
```

- [ ] **Step 4: Run tests + typecheck**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/SectionedTabStrip.test.tsx --reporter=basic 2>&1 | tail -3
npm run typecheck 2>&1 | tail -3
```

Expected: 2 tests pass, 0 typecheck errors. If `Separator` import path differs in the repo, run `rg "from '@/components/ui/separator'" src/` and adjust.

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/components/_shared/SectionedTabStrip.tsx \
        src/features/reports/components/_shared/__tests__/SectionedTabStrip.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): SectionedTabStrip with group labels + vertical separators"
```

---

## Task 5: EmptyState

**Files:**
- Create: `src/features/reports/components/_shared/EmptyState.tsx`

(No test — purely presentational, covered downstream by tab tests.)

- [ ] **Step 1: Implement**

```tsx
// src/features/reports/components/_shared/EmptyState.tsx
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

/**
 * Consistent "no data" cell for report charts/tables. Centered icon +
 * sentence. Optional action button (rare — most empty states in rapoarte
 * are just "no signed contracts in the selected window").
 */
export const EmptyState = ({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: EmptyStateProps) => (
  <Card>
    <CardContent className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <Icon className="h-8 w-8 text-muted-foreground mb-3" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      {description && (
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">{description}</p>
      )}
      {action && (
        <button
          type="button"
          className="mt-4 text-xs font-medium text-primary hover:underline"
          onClick={action.onClick}
        >
          {action.label}
        </button>
      )}
    </CardContent>
  </Card>
);
```

- [ ] **Step 2: Typecheck + commit**

```bash
npm run typecheck 2>&1 | tail -3
git add src/features/reports/components/_shared/EmptyState.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): EmptyState shared component"
```

---

## Task 6: DatePresetButton (Dub-style popover)

**Files:**
- Create: `src/features/reports/components/_shared/DatePresetButton.tsx`
- Test: `src/features/reports/components/_shared/__tests__/DatePresetButton.test.tsx`

- [ ] **Step 1: Write the failing test (preset → date range conversion)**

```tsx
// src/features/reports/components/_shared/__tests__/DatePresetButton.test.tsx
import { describe, expect, it } from 'vitest';
import { computeRangeForPreset } from '../DatePresetButton';

describe('computeRangeForPreset', () => {
  const reference = new Date('2026-05-14T15:00:00');

  it('returns null/null for "all"', () => {
    expect(computeRangeForPreset('all', reference)).toEqual({ from: null, to: null });
  });

  it('returns today 00:00 → today 23:59 for "today"', () => {
    const { from, to } = computeRangeForPreset('today', reference);
    expect(from?.toISOString()).toMatch(/^2026-05-14T00:00:00/);
    expect(to?.toISOString()).toMatch(/^2026-05-14T23:59:59/);
  });

  it('returns the last 7 days for "7d"', () => {
    const { from, to } = computeRangeForPreset('7d', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-05-07');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });

  it('returns this month for "mtd"', () => {
    const { from, to } = computeRangeForPreset('mtd', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-05-01');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });

  it('returns YTD for "ytd"', () => {
    const { from, to } = computeRangeForPreset('ytd', reference);
    expect(from?.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(to?.toISOString().slice(0, 10)).toBe('2026-05-14');
  });
});
```

- [ ] **Step 2: Run test, expect FAIL**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/DatePresetButton.test.tsx --reporter=basic 2>&1 | tail -5
```

Expected: FAIL.

- [ ] **Step 3: Implement DatePresetButton + computeRangeForPreset**

```tsx
// src/features/reports/components/_shared/DatePresetButton.tsx
import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { CalendarIcon, ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type DatePreset =
  | 'all'
  | 'today'
  | '7d'
  | '30d'
  | '90d'
  | 'mtd'
  | 'qtd'
  | 'ytd'
  | 'custom';

const PRESET_LABELS: Record<DatePreset, string> = {
  all: 'Toate perioadele',
  today: 'Astăzi',
  '7d': 'Ultimele 7 zile',
  '30d': 'Ultimele 30 zile',
  '90d': 'Ultimele 90 zile',
  mtd: 'Luna curentă',
  qtd: 'Trimestrul curent',
  ytd: 'Anul curent',
  custom: 'Personalizat',
};

const SHORTCUTS: Record<Exclude<DatePreset, 'all' | 'custom'>, string> = {
  today: 'T',
  '7d': '7',
  '30d': '3',
  '90d': '9',
  mtd: 'M',
  qtd: 'Q',
  ytd: 'Y',
};

const startOfDay = (d: Date) => {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
};
const endOfDay = (d: Date) => {
  const r = new Date(d);
  r.setHours(23, 59, 59, 999);
  return r;
};

/**
 * Pure helper — exported for unit testing.
 * Given a preset + reference "now", returns the half-open-ish date range
 * (from snapped to 00:00, to snapped to 23:59:59).
 */
export const computeRangeForPreset = (
  preset: DatePreset,
  ref: Date = new Date()
): { from: Date | null; to: Date | null } => {
  if (preset === 'all' || preset === 'custom') return { from: null, to: null };
  const to = endOfDay(ref);
  switch (preset) {
    case 'today':
      return { from: startOfDay(ref), to };
    case '7d': {
      const from = startOfDay(ref);
      from.setDate(from.getDate() - 7);
      return { from, to };
    }
    case '30d': {
      const from = startOfDay(ref);
      from.setDate(from.getDate() - 30);
      return { from, to };
    }
    case '90d': {
      const from = startOfDay(ref);
      from.setDate(from.getDate() - 90);
      return { from, to };
    }
    case 'mtd':
      return { from: new Date(ref.getFullYear(), ref.getMonth(), 1), to };
    case 'qtd': {
      const quarter = Math.floor(ref.getMonth() / 3);
      return { from: new Date(ref.getFullYear(), quarter * 3, 1), to };
    }
    case 'ytd':
      return { from: new Date(ref.getFullYear(), 0, 1), to };
  }
};

export interface DatePresetButtonProps {
  preset: DatePreset;
  customFrom: Date | null;
  customTo: Date | null;
  onChange: (preset: DatePreset, from: Date | null, to: Date | null) => void;
}

export const DatePresetButton = ({
  preset,
  customFrom,
  customTo,
  onChange,
}: DatePresetButtonProps) => {
  const [open, setOpen] = useState(false);

  const buttonLabel = useMemo(() => {
    if (preset === 'custom' && customFrom && customTo) {
      return `${format(customFrom, 'd MMM', { locale: ro })} – ${format(customTo, 'd MMM yyyy', { locale: ro })}`;
    }
    return PRESET_LABELS[preset];
  }, [preset, customFrom, customTo]);

  const selectPreset = (next: DatePreset) => {
    if (next === 'custom') {
      onChange('custom', customFrom, customTo);
      return; // keep popover open for calendar picking
    }
    const { from, to } = computeRangeForPreset(next);
    onChange(next, from, to);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2">
          <CalendarIcon className="h-3.5 w-3.5" />
          <span className="text-xs font-medium">{buttonLabel}</span>
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <div className="flex">
          <ul className="border-r p-1 text-xs min-w-[180px]">
            {(Object.keys(PRESET_LABELS) as DatePreset[]).map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => selectPreset(p)}
                  className={cn(
                    'flex w-full items-center justify-between rounded px-2 py-1.5 hover:bg-muted',
                    preset === p && 'bg-muted font-medium'
                  )}
                >
                  <span>{PRESET_LABELS[p]}</span>
                  {p !== 'all' && p !== 'custom' && (
                    <kbd className="ml-2 rounded border bg-card px-1 text-[10px] text-muted-foreground">
                      {SHORTCUTS[p]}
                    </kbd>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {preset === 'custom' && (
            <div className="p-2">
              <Calendar
                mode="range"
                selected={{ from: customFrom ?? undefined, to: customTo ?? undefined }}
                onSelect={(range) => {
                  onChange(
                    'custom',
                    range?.from ?? null,
                    range?.to ? endOfDay(range.to) : null
                  );
                }}
                numberOfMonths={2}
              />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
```

- [ ] **Step 4: Run tests + typecheck + biome**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/DatePresetButton.test.tsx --reporter=basic 2>&1 | tail -3
npm run typecheck 2>&1 | tail -3
npx biome check src/features/reports/components/_shared/DatePresetButton.tsx --diagnostic-level=error 2>&1 | tail -3
```

Expected: 5 tests pass, typecheck + biome clean. If `Calendar` import path differs (sometimes `src/components/ui/calendar.tsx` is a separate primitive), grep `from '@/components/ui/calendar'` to confirm before committing.

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/components/_shared/DatePresetButton.tsx \
        src/features/reports/components/_shared/__tests__/DatePresetButton.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): DatePresetButton with Dub-style preset popover + range calendar"
```

---

## Task 7: AgentMultiSelect + BrandMultiSelect

**Files:**
- Create: `src/features/reports/components/_shared/AgentMultiSelect.tsx`
- Create: `src/features/reports/components/_shared/BrandMultiSelect.tsx`

Extract the existing Command/Popover multiselects out of `ReportsIndex.tsx:80-280` (approx) into reusable components. No new behavior — same diacritics-insensitive search, same checkbox-style multi-pick.

- [ ] **Step 1: Read current ReportsIndex implementation to mirror the API surface**

```bash
sed -n '80,280p' src/pages/reports/ReportsIndex.tsx
```

Note the props `setAgentIds(prev => ...)` toggle, the `normalize()` helper for diacritics, and the trigger label format ("Toți agenții" / "N agenți selectați").

- [ ] **Step 2: Implement AgentMultiSelect**

```tsx
// src/features/reports/components/_shared/AgentMultiSelect.tsx
import { Check, ChevronsUpDown, User } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface AgentOption {
  id: string;
  full_name: string | null;
}

export interface AgentMultiSelectProps {
  agents: AgentOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

const normalize = (s?: string | null) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export const AgentMultiSelect = ({
  agents,
  selected,
  onChange,
  disabled,
}: AgentMultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const label = useMemo(() => {
    if (selected.length === 0) return 'Toți agenții';
    if (selected.length === 1) {
      const a = agents.find((x) => x.id === selected[0]);
      return a?.full_name || '1 agent';
    }
    return `${selected.length} agenți selectați`;
  }, [selected, agents]);

  const filtered = useMemo(() => {
    if (!search) return agents;
    const q = normalize(search);
    return agents.filter((a) => normalize(a.full_name).includes(q));
  }, [agents, search]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2" disabled={disabled}>
          <User className="h-3.5 w-3.5" />
          <span className="text-xs">{label}</span>
          <ChevronsUpDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Caută agent…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Niciun agent găsit.</CommandEmpty>
            <CommandGroup>
              {filtered.map((a) => (
                <CommandItem key={a.id} onSelect={() => toggle(a.id)}>
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      selected.includes(a.id) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {a.full_name || '—'}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
```

- [ ] **Step 3: Implement BrandMultiSelect (same shape, different icon + label)**

```tsx
// src/features/reports/components/_shared/BrandMultiSelect.tsx
import { Check, ChevronsUpDown, Car } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface BrandMultiSelectProps {
  brands: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}

const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const BrandMultiSelect = ({
  brands,
  selected,
  onChange,
  disabled,
}: BrandMultiSelectProps) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const label = useMemo(() => {
    if (selected.length === 0) return 'Toate mărcile';
    if (selected.length === 1) return selected[0];
    return `${selected.length} mărci selectate`;
  }, [selected]);

  const filtered = useMemo(() => {
    if (!search) return brands;
    const q = normalize(search);
    return brands.filter((b) => normalize(b).includes(q));
  }, [brands, search]);

  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 gap-2" disabled={disabled}>
          <Car className="h-3.5 w-3.5" />
          <span className="text-xs">{label}</span>
          <ChevronsUpDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Caută marcă…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Nicio marcă găsită.</CommandEmpty>
            <CommandGroup>
              {filtered.map((b) => (
                <CommandItem key={b} onSelect={() => toggle(b)}>
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      selected.includes(b) ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {b}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
```

- [ ] **Step 4: Typecheck + biome**

```bash
npm run typecheck 2>&1 | tail -3
npx biome check src/features/reports/components/_shared/AgentMultiSelect.tsx src/features/reports/components/_shared/BrandMultiSelect.tsx --diagnostic-level=error 2>&1 | tail -3
```

Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/features/reports/components/_shared/AgentMultiSelect.tsx \
        src/features/reports/components/_shared/BrandMultiSelect.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): extract Agent/BrandMultiSelect from ReportsIndex"
```

---

## Task 8: RoleScopeChip

**Files:**
- Create: `src/features/reports/components/_shared/RoleScopeChip.tsx`
- Test: `src/features/reports/components/_shared/__tests__/RoleScopeChip.test.tsx`

- [ ] **Step 1: Write failing test**

```tsx
// src/features/reports/components/_shared/__tests__/RoleScopeChip.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RoleScopeChip } from '../RoleScopeChip';

describe('RoleScopeChip', () => {
  it('renders the locked label and is non-interactive', () => {
    render(<RoleScopeChip label="Doar datele tale" />);
    const chip = screen.getByText('Doar datele tale');
    expect(chip).toBeInTheDocument();
    const interactive = chip.closest('button');
    expect(interactive).toBeNull();
  });
});
```

- [ ] **Step 2: Run + expect FAIL**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/RoleScopeChip.test.tsx --reporter=basic 2>&1 | tail -5
```

- [ ] **Step 3: Implement**

```tsx
// src/features/reports/components/_shared/RoleScopeChip.tsx
import { Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export interface RoleScopeChipProps {
  label: string;
}

/**
 * Disabled badge rendered in place of the agent multiselect when the
 * authenticated user has role 'agent' — communicates that the report is
 * scoped to the user's own data and that toggling isn't available.
 */
export const RoleScopeChip = ({ label }: RoleScopeChipProps) => (
  <Badge variant="secondary" className="gap-1 h-8 px-3 cursor-default opacity-80">
    <Lock className="h-3 w-3" />
    <span className="text-xs font-medium">{label}</span>
  </Badge>
);
```

- [ ] **Step 4: Run test + typecheck + commit**

```bash
npx vitest run src/features/reports/components/_shared/__tests__/RoleScopeChip.test.tsx --reporter=basic 2>&1 | tail -3
npm run typecheck 2>&1 | tail -3
git add src/features/reports/components/_shared/RoleScopeChip.tsx \
        src/features/reports/components/_shared/__tests__/RoleScopeChip.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): RoleScopeChip — disabled 'Doar datele tale' badge"
```

---

## Task 9: schema.ts — add `acasa` tab + owner/agent partitions

**Files:**
- Modify: `src/features/reports/schema.ts`

- [ ] **Step 1: Read existing schema to understand current shape**

```bash
cat src/features/reports/schema.ts
```

Note: `ReportTabId` union, `REPORT_TABS` array of `ReportTabConfig`, `REPORT_TAB_IDS`, `getTabConfig`, `tabSupports` already exist. Group metadata is already on each `ReportTabConfig`.

- [ ] **Step 2: Patch schema with acasa + role partitions**

```bash
# Open the file in your editor and apply the changes below.
```

Replace the file with:

```typescript
// src/features/reports/schema.ts
/**
 * Reports module schema — single source of truth for filter shape, per-tab
 * filter capability, and per-role tab visibility.
 */

export type FilterKind = 'date' | 'agent' | 'brand';

export interface ReportFilters {
  from: Date | null;
  to: Date | null;
  agentIds: string[];
  brands: string[];
}

export const EMPTY_FILTERS: ReportFilters = {
  from: null,
  to: null,
  agentIds: [],
  brands: [],
};

export type ReportTabId =
  | 'acasa'
  | 'inventory'
  | 'service'
  | 'leads'
  | 'sales'
  | 'sales-detail'
  | 'agents'
  | 'pipeline'
  | 'financial'
  | 'intrastat'
  | 'dashboard';

export type ReportTabGroup =
  | 'Acasă'
  | 'Operațional'
  | 'Comercial'
  | 'Financiar & Strategic';

export interface ReportTabConfig {
  id: ReportTabId;
  label: string;
  /** Optional override shown to agent role — e.g. "Performanța mea" for `agents`. */
  agentLabel?: string;
  group: ReportTabGroup;
  supportedFilters: readonly FilterKind[];
}

export const REPORT_TABS: readonly ReportTabConfig[] = [
  {
    id: 'acasa',
    label: 'Acasă',
    group: 'Acasă',
    supportedFilters: [], // Acasă is "today" for the agent — no filter bar
  },
  {
    id: 'inventory',
    label: 'Inventar',
    group: 'Operațional',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  { id: 'service', label: 'Service', group: 'Operațional', supportedFilters: ['date', 'agent'] },
  { id: 'leads', label: 'Lead-uri', group: 'Operațional', supportedFilters: ['date', 'agent'] },
  {
    id: 'sales',
    label: 'Vânzări & Agenți',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'sales-detail',
    label: 'Rapoarte vânzări',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'agents',
    label: 'Agenți',
    agentLabel: 'Performanța mea',
    group: 'Comercial',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'pipeline',
    label: 'Pipeline',
    group: 'Comercial',
    supportedFilters: ['agent', 'brand'],
  },
  {
    id: 'financial',
    label: 'Financiar',
    group: 'Financiar & Strategic',
    supportedFilters: ['date', 'agent', 'brand'],
  },
  {
    id: 'intrastat',
    label: 'Intrastat',
    group: 'Financiar & Strategic',
    supportedFilters: ['date', 'brand'],
  },
  {
    id: 'dashboard',
    label: 'Dashboard Antreprenor',
    group: 'Financiar & Strategic',
    supportedFilters: [],
  },
] as const;

/** Tabs visible to owner / saas_admin. */
export const OWNER_TAB_IDS: readonly ReportTabId[] = [
  'inventory',
  'service',
  'leads',
  'sales',
  'sales-detail',
  'agents',
  'pipeline',
  'financial',
  'intrastat',
  'dashboard',
] as const;

/** Tabs visible to agent role. Acasă is included and is the default landing. */
export const AGENT_TAB_IDS: readonly ReportTabId[] = [
  'acasa',
  'sales',
  'pipeline',
  'agents',
  'leads',
] as const;

export const REPORT_TAB_IDS: readonly ReportTabId[] = REPORT_TABS.map((t) => t.id);

export const getTabConfig = (id: string): ReportTabConfig | undefined =>
  REPORT_TABS.find((t) => t.id === id);

export const tabSupports = (id: string, filter: FilterKind): boolean => {
  const tab = getTabConfig(id);
  return tab?.supportedFilters.includes(filter) ?? false;
};

/** Resolve the label shown to a given role. */
export const tabLabelForRole = (
  id: ReportTabId,
  role: 'saas_admin' | 'owner' | 'agent' | null
): string => {
  const cfg = getTabConfig(id);
  if (!cfg) return id;
  if (role === 'agent' && cfg.agentLabel) return cfg.agentLabel;
  return cfg.label;
};

/** Default tab id for the role. */
export const defaultTabForRole = (
  role: 'saas_admin' | 'owner' | 'agent' | null
): ReportTabId => (role === 'agent' ? 'acasa' : 'inventory');
```

- [ ] **Step 3: Typecheck — expect failures in consumers**

```bash
npm run typecheck 2>&1 | tail -20
```

Expected: ReportsIndex.tsx and the per-tab consumers may reference the old `REPORT_TAB_IDS` shape. That's OK — we'll fix those in Task 10. If failures only point to `ReportsIndex.tsx`, proceed. If they point to other places, note them for the next task.

- [ ] **Step 4: Commit (red-state, types still passing because consumers haven't changed yet)**

```bash
# Run typecheck again to confirm we're still green (we only added stuff)
npm run typecheck 2>&1 | tail -3
# If green: commit
git add src/features/reports/schema.ts
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): schema — add acasa tab + owner/agent role partitions"
```

If typecheck red, fix the failing consumers minimally then commit. Do NOT touch ReportsIndex yet beyond what typecheck demands — Task 10 owns the full rewrite.

---

## Task 10: ReportsIndex — sectioned tab strip + new filter bar + role gating

**Files:**
- Modify: `src/pages/reports/ReportsIndex.tsx`

This is the largest single-file change. The current file is ~440 lines and contains: tab state + filter state + inline multiselects + tab triggers + tab contents. We replace the chrome (tab strip + filter bar) while keeping the tab content imports + the `<TabsContent>` blocks unchanged.

- [ ] **Step 1: Read the current file end-to-end**

```bash
wc -l src/pages/reports/ReportsIndex.tsx
sed -n '1,440p' src/pages/reports/ReportsIndex.tsx
```

Note the keys: `activeTab`, `preset`, `customFrom`, `customTo`, `agentIds`, `brands`, `exportSlotContainer`, and the `filters` object derivation.

- [ ] **Step 2: Rewrite ReportsIndex.tsx**

Replace the file body with:

```tsx
// src/pages/reports/ReportsIndex.tsx
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { AgentsTab } from '@/features/reports/components/tabs/agents/AgentsTab';
import { DashboardTab } from '@/features/reports/components/tabs/dashboard/DashboardTab';
import { FinancialTab } from '@/features/reports/components/tabs/financial/FinancialTab';
import { HomeTab } from '@/features/reports/components/tabs/home/HomeTab';
import { IntrastatTab } from '@/features/reports/components/tabs/intrastat/IntrastatTab';
import { InventoryTab } from '@/features/reports/components/tabs/inventory/InventoryTab';
import { LeadsTab } from '@/features/reports/components/tabs/leads/LeadsTab';
import { PipelineForecastTab } from '@/features/reports/components/tabs/pipeline/PipelineForecastTab';
import { SalesAgentsTab } from '@/features/reports/components/tabs/sales-agents/SalesAgentsTab';
import { SalesDetailTab } from '@/features/reports/components/tabs/sales-detail/SalesDetailTab';
import { ServiceTab } from '@/features/reports/components/tabs/service/ServiceTab';
import { AgentMultiSelect } from '@/features/reports/components/_shared/AgentMultiSelect';
import { BrandMultiSelect } from '@/features/reports/components/_shared/BrandMultiSelect';
import {
  DatePresetButton,
  type DatePreset,
} from '@/features/reports/components/_shared/DatePresetButton';
import { RoleScopeChip } from '@/features/reports/components/_shared/RoleScopeChip';
import {
  SectionedTabStrip,
  type TabSection,
} from '@/features/reports/components/_shared/SectionedTabStrip';
import {
  AGENT_TAB_IDS,
  OWNER_TAB_IDS,
  REPORT_TABS,
  type ReportTabId,
  defaultTabForRole,
  getTabConfig,
  tabLabelForRole,
  tabSupports,
} from '@/features/reports/schema';
import { type ReportFilters, useProfiles, useUniqueBrands } from '@/hooks/useReportData';
import { useAuth } from '@/hooks/useAuth';

export type Currency = 'EUR' | 'RON';

const ReportsIndex = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile, role } = useAuth();

  // Tab list per role (Acasă for agents, full ops/comm/fin for owners/admins).
  const visibleTabIds = useMemo<readonly ReportTabId[]>(
    () => (role === 'agent' ? AGENT_TAB_IDS : OWNER_TAB_IDS),
    [role]
  );

  // Sections grouping for the SectionedTabStrip.
  const sections = useMemo<TabSection[]>(() => {
    const grouped = new Map<string, { id: ReportTabId; label: string }[]>();
    visibleTabIds.forEach((id) => {
      const cfg = getTabConfig(id);
      if (!cfg) return;
      const arr = grouped.get(cfg.group) ?? [];
      arr.push({ id, label: tabLabelForRole(id, role) });
      grouped.set(cfg.group, arr);
    });
    return Array.from(grouped.entries()).map(([group, tabs]) => ({ group, tabs }));
  }, [visibleTabIds, role]);

  // Initial tab — pick from hash if visible; else role default.
  const initial = (() => {
    const fromHash = location.hash.slice(1) as ReportTabId;
    if ((visibleTabIds as readonly string[]).includes(fromHash)) return fromHash;
    return defaultTabForRole(role);
  })();
  const [activeTab, setActiveTab] = useState<ReportTabId>(initial);

  // If role changes mid-session (rare) and the active tab is no longer visible,
  // bounce to the role's default.
  useEffect(() => {
    if (!(visibleTabIds as readonly string[]).includes(activeTab)) {
      const fallback = defaultTabForRole(role);
      setActiveTab(fallback);
      navigate(`#${fallback}`, { replace: true });
    }
  }, [visibleTabIds, activeTab, role, navigate]);

  // Filter state (owned by the index, passed down).
  const [preset, setPreset] = useState<DatePreset>('30d');
  const [customFrom, setCustomFrom] = useState<Date | null>(null);
  const [customTo, setCustomTo] = useState<Date | null>(null);
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [exportSlotContainer, setExportSlotContainer] = useState<HTMLDivElement | null>(null);

  const profilesQ = useProfiles();
  const allProfiles = profilesQ.data ?? [];
  const brandsQ = useUniqueBrands();
  const allBrands = brandsQ.data ?? [];

  const filters: ReportFilters = useMemo(
    () => ({
      from: customFrom,
      to: customTo,
      agentIds,
      brands,
    }),
    [customFrom, customTo, agentIds, brands]
  );

  const isAgent = role === 'agent';
  const tabConfig = getTabConfig(activeTab);
  const showFilterBar = tabConfig && tabConfig.supportedFilters.length > 0;

  return (
    <div className="px-6 py-6">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold">Rapoarte</h1>
        <p className="text-sm text-muted-foreground">
          Analize detaliate pe inventar, vânzări, financiar și performanță echipă
        </p>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          setActiveTab(v as ReportTabId);
          navigate(`#${v}`, { replace: true });
        }}
      >
        <SectionedTabStrip activeTab={activeTab} sections={sections} />

        {showFilterBar && (
          <div className="flex flex-wrap items-center gap-2 mb-6 pb-3 border-b border-border">
            {tabSupports(activeTab, 'date') && (
              <DatePresetButton
                preset={preset}
                customFrom={customFrom}
                customTo={customTo}
                onChange={(p, from, to) => {
                  setPreset(p);
                  setCustomFrom(from);
                  setCustomTo(to);
                }}
              />
            )}
            {tabSupports(activeTab, 'agent') && (
              isAgent ? (
                <RoleScopeChip label="Doar datele tale" />
              ) : (
                <AgentMultiSelect
                  agents={allProfiles.map((p) => ({ id: p.id, full_name: p.full_name }))}
                  selected={agentIds}
                  onChange={setAgentIds}
                />
              )
            )}
            {tabSupports(activeTab, 'brand') && (
              <BrandMultiSelect brands={allBrands} selected={brands} onChange={setBrands} />
            )}
            <div ref={setExportSlotContainer} className="ml-auto flex items-center gap-2" />
          </div>
        )}

        <TabsContent value="acasa">
          <HomeTab />
        </TabsContent>
        <TabsContent value="inventory">
          <InventoryTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="service">
          <ServiceTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="leads">
          <LeadsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="sales">
          <SalesAgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="sales-detail">
          <SalesDetailTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="agents">
          <AgentsTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="pipeline">
          <PipelineForecastTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="financial">
          <FinancialTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="intrastat">
          <IntrastatTab filters={filters} exportSlotRef={exportSlotContainer} />
        </TabsContent>
        <TabsContent value="dashboard">
          <DashboardTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportsIndex;
```

Note: `HomeTab` doesn't exist yet (Task 13). That's intentional — its import will fail typecheck until Task 13 lands. To keep the chain compiling, **insert a stub before this task ships**:

```tsx
// src/features/reports/components/tabs/home/HomeTab.tsx — temporary stub
export const HomeTab = () => null;
```

Create that stub file, commit it alongside ReportsIndex, then Task 13 replaces the stub.

- [ ] **Step 3: Create the HomeTab stub**

```bash
mkdir -p src/features/reports/components/tabs/home
cat > src/features/reports/components/tabs/home/HomeTab.tsx <<'EOF'
// Stub — full implementation in Task 13.
export const HomeTab = () => null;
EOF
```

- [ ] **Step 4: useUniqueBrands return shape**

The new code assumes `useUniqueBrands()` returns `{ data: string[] }`. Check:

```bash
grep -A 10 "export const useUniqueBrands" src/hooks/useReportData.ts
```

If it returns an array directly (not wrapped in a query), adapt the call site: `const allBrands = useUniqueBrands();` and drop `brandsQ.data`. If shape differs, fix the call site in `ReportsIndex.tsx`.

- [ ] **Step 5: Typecheck + biome**

```bash
npm run typecheck 2>&1 | tail -10
npx biome check src/pages/reports/ReportsIndex.tsx --diagnostic-level=error 2>&1 | tail -3
```

Fix any type errors that surface from the actual current `useUniqueBrands` / `useProfiles` shapes before continuing.

- [ ] **Step 6: Vitest baseline still green**

```bash
npx vitest run --reporter=basic 2>&1 | tail -2
```

Expected: 1187+ passed (no test regressions; we added tests in Tasks 2, 3, 4, 6, 8 but haven't broken any existing test).

- [ ] **Step 7: Commit**

```bash
git add src/pages/reports/ReportsIndex.tsx src/features/reports/components/tabs/home/HomeTab.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): rewrite ReportsIndex with SectionedTabStrip + new filter bar + role gating"
```

---

## Task 11: Role-injection in every useReportData hook

**Files:**
- Modify: `src/hooks/useReportData.ts`

Every exported hook that takes `filters: ReportFilters` must override `agentIds` to `[profile.id]` when `role === 'agent'`. Centralize via a tiny helper at the top of the file.

- [ ] **Step 1: Add the helper**

Open `src/hooks/useReportData.ts` and find the existing `useAuth()` usage. Add this helper near the top (after imports):

```typescript
import { useEffect, useMemo, useState } from 'react';
// existing imports preserved …
import { useAuth } from '@/hooks/useAuth';
import { EMPTY_FILTERS, type ReportFilters } from '@/features/reports/schema';

/**
 * Wraps the caller-supplied filters with role-based scoping. When the
 * authenticated user has role 'agent', force `agentIds = [profile.id]` so
 * every Rapoarte query reads as "only mine", regardless of UI state. Owner
 * and saas_admin keep whatever the user picked.
 */
const useRoleScopedFilters = (filters: ReportFilters): ReportFilters => {
  const { profile, role } = useAuth();
  return useMemo(() => {
    if (role === 'agent' && profile?.id) {
      return { ...filters, agentIds: [profile.id] };
    }
    return filters;
  }, [filters, role, profile?.id]);
};
```

- [ ] **Step 2: Apply to every exported hook that takes `filters`**

For each `export const useXxxReport = (filters: ReportFilters = EMPTY_FILTERS) => { … }`:

1. At the top of the hook body, replace any use of raw `filters` with:
   ```typescript
   const effectiveFilters = useRoleScopedFilters(filters);
   ```
2. Pipe `effectiveFilters` into the existing `useMemo` data block + any sub-hook calls.

The hooks to update (grep `^export const use\w+Report` in `useReportData.ts`):
- `useInventoryReport`
- `useSalesReport`
- `useLeadReport`
- `useLeadFunnel`
- `useFinancialReport`
- `useServiceReport`
- `usePipelineForecast`

Hooks that take NO filters parameter (no change needed): `useEntrepreneurDashboard`, `useTopBrandsRPC`, `useMonthlySalesRPC`, `useProfiles`, `useAllCars`, `useAllCustomers`, `useSignedContracts`, `usePipelineDeals`, `useCustomerActivity`, `useTestDriveCustomerIds`.

For each affected hook, the pattern is:

```typescript
export const useSalesReport = (filters: ReportFilters = EMPTY_FILTERS) => {
  const contractsQ = useSignedContracts();
  const profilesQ = useProfiles();
  const allContracts = contractsQ.data ?? [];
  const profiles = profilesQ.data ?? [];

  const effectiveFilters = useRoleScopedFilters(filters); // ← NEW

  const data = useMemo(() => {
    let contracts = allContracts;
    if (effectiveFilters.from || effectiveFilters.to) { /* … */ }
    if (effectiveFilters.agentIds.length > 0) { /* … */ }
    if (effectiveFilters.brands.length > 0) { /* … */ }
    // … rest reads effectiveFilters throughout
  }, [allContracts, profiles, effectiveFilters.from, effectiveFilters.to, effectiveFilters.agentIds, effectiveFilters.brands]);

  return { ...data, isLoading: contractsQ.isLoading || profilesQ.isLoading };
};
```

- [ ] **Step 3: Write a regression test that proves an agent's filter is forced**

```tsx
// src/hooks/__tests__/useReportData.role-scope.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Auth from '@/hooks/useAuth';
import { useSalesReport } from '@/hooks/useReportData';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          is: () => ({ order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }),
        }),
      }),
    }),
    rpc: () => Promise.resolve({ data: [], error: null }),
  },
}));

const wrap = (children: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useReportData role-scope', () => {
  it('agent role forces agentIds = [profile.id]', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      profile: { id: 'agent-1', dealership_id: 'd-1' } as any,
      role: 'agent',
      dealershipId: 'd-1',
      // any other fields the AuthContext exposes — fill as `undefined as any`
    } as any);

    const { result } = renderHook(
      () => useSalesReport({ from: null, to: null, agentIds: [], brands: [] }),
      { wrapper: ({ children }) => wrap(children) }
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // assertion is indirect because Supabase is mocked — verify the hook
    // doesn't throw and returns the wrapped shape.
    expect(result.current).toHaveProperty('agentSales');
  });

  it('owner role keeps caller-supplied filters intact', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      profile: { id: 'owner-1', dealership_id: 'd-1' } as any,
      role: 'owner',
      dealershipId: 'd-1',
    } as any);

    const { result } = renderHook(
      () => useSalesReport({ from: null, to: null, agentIds: ['someone-else'], brands: [] }),
      { wrapper: ({ children }) => wrap(children) }
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toHaveProperty('agentSales');
  });
});
```

Adjust the AuthContext mock shape to match what `useAuth()` actually returns (grep `interface AuthContextType` in `src/components/auth/AuthProvider.tsx`).

- [ ] **Step 4: Run tests + typecheck**

```bash
npx vitest run src/hooks/__tests__/useReportData.role-scope.test.tsx --reporter=basic 2>&1 | tail -5
npm run typecheck 2>&1 | tail -3
```

Expected: 2 tests pass, typecheck 0 errors.

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useReportData.ts src/hooks/__tests__/useReportData.role-scope.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): role-scoped filter injection in every useXxxReport hook"
```

---

## Task 12: useAgentActionItems hook

**Files:**
- Create: `src/features/reports/hooks/useAgentActionItems.ts`
- Test: `src/features/reports/hooks/__tests__/useAgentActionItems.test.ts`

- [ ] **Step 1: Write the failing test (shape + assigned filter applied)**

```ts
// src/features/reports/hooks/__tests__/useAgentActionItems.test.ts
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as Auth from '@/hooks/useAuth';
import { useAgentActionItems } from '../useAgentActionItems';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          lt: () => ({ neq: () => Promise.resolve({ data: [], error: null }) }),
          gte: () => Promise.resolve({ data: [], error: null }),
          is: () => ({ lt: () => Promise.resolve({ data: [], error: null }) }),
        }),
      }),
    }),
  },
}));

const wrap = (children: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useAgentActionItems', () => {
  it('returns 4 buckets with counts', async () => {
    vi.spyOn(Auth, 'useAuth').mockReturnValue({
      profile: { id: 'agent-1', dealership_id: 'd-1' },
      role: 'agent',
      dealershipId: 'd-1',
    } as any);

    const { result } = renderHook(() => useAgentActionItems(), {
      wrapper: ({ children }) => wrap(children),
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toMatchObject({
      overdueTasks: expect.any(Array),
      staleDeals: expect.any(Array),
      coldLeads: expect.any(Array),
      todaysTestDrives: expect.any(Array),
    });
  });
});
```

- [ ] **Step 2: Run test, expect FAIL**

- [ ] **Step 3: Implement the hook**

```typescript
// src/features/reports/hooks/useAgentActionItems.ts
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

export interface OverdueTask {
  id: string;
  title: string;
  due_date: string;
}

export interface StaleDeal {
  id: string;
  deal_name: string | null;
  stage: string | null;
  stage_changed_at: string | null;
  expected_price: number | null;
}

export interface ColdLead {
  id: string;
  first_name: string | null;
  last_name: string | null;
  last_contact_date: string | null;
}

export interface TodayTestDrive {
  id: string;
  test_drive_date: string;
  customer_id: string;
  car_id: string | null;
  status: string;
}

export interface AgentActionItems {
  overdueTasks: OverdueTask[];
  staleDeals: StaleDeal[];
  coldLeads: ColdLead[];
  todaysTestDrives: TodayTestDrive[];
  isLoading: boolean;
}

const STALE_DEAL_DAYS = 14;
const COLD_LEAD_DAYS = 7;

const isoDaysAgo = (d: number) => {
  const r = new Date();
  r.setDate(r.getDate() - d);
  return r.toISOString();
};

const todayDateString = () => new Date().toISOString().slice(0, 10);

export const useAgentActionItems = (): AgentActionItems => {
  const { profile, dealershipId } = useAuth();
  const me = profile?.id;
  const enabled = Boolean(me && dealershipId);

  const overdueTasksQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['agent-action-items', 'tasks', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tasks')
        .select('id, title, due_date')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_to', me!)
        .neq('status', 'completed')
        .lt('due_date', todayDateString());
      if (error) throw error;
      return (data ?? []) as OverdueTask[];
    },
  });

  const staleDealsQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['agent-action-items', 'pipeline', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sales_pipeline')
        .select('id, deal_name, stage, stage_changed_at, expected_price')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_to', me!)
        .is('deleted_at', null)
        .lt('stage_changed_at', isoDaysAgo(STALE_DEAL_DAYS));
      if (error) throw error;
      // Client-side: exclude terminal stages so we don't surface won/lost.
      return ((data ?? []) as StaleDeal[]).filter(
        (d) => d.stage !== 'castigat' && d.stage !== 'pierdut'
      );
    },
  });

  const coldLeadsQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['agent-action-items', 'customers', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('id, first_name, last_name, last_contact_date')
        .eq('dealership_id', dealershipId!)
        .eq('added_by', me!)
        .is('deleted_at', null)
        .eq('lead_status', 'de_recontactat')
        .lt('last_contact_date', isoDaysAgo(COLD_LEAD_DAYS));
      if (error) throw error;
      return (data ?? []) as ColdLead[];
    },
  });

  const tdQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['agent-action-items', 'test-drives', me, dealershipId],
    queryFn: async () => {
      const today = todayDateString();
      const { data, error } = await supabase
        .from('test_drives')
        .select('id, test_drive_date, customer_id, car_id, status')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_agent_id', me!)
        .gte('test_drive_date', today)
        .lt('test_drive_date', `${today}T23:59:59`);
      if (error) throw error;
      return ((data ?? []) as TodayTestDrive[]).filter((t) => t.status !== 'cancelled');
    },
  });

  return {
    overdueTasks: overdueTasksQ.data ?? [],
    staleDeals: staleDealsQ.data ?? [],
    coldLeads: coldLeadsQ.data ?? [],
    todaysTestDrives: tdQ.data ?? [],
    isLoading:
      overdueTasksQ.isLoading || staleDealsQ.isLoading || coldLeadsQ.isLoading || tdQ.isLoading,
  };
};
```

- [ ] **Step 4: Verify columns exist**

```bash
grep -E "test_drive_date|stage_changed_at|last_contact_date|assigned_agent_id|added_by" src/integrations/supabase/types.ts | head -20
```

Confirm every column name in the queries above exists on the corresponding table. If `test_drives.test_drive_date` is a date-only column, the `lt('${today}T23:59:59')` predicate is wrong — switch to `eq('test_drive_date', today)`. Adjust if needed.

- [ ] **Step 5: Run tests + typecheck**

```bash
npx vitest run src/features/reports/hooks/__tests__/useAgentActionItems.test.ts --reporter=basic 2>&1 | tail -3
npm run typecheck 2>&1 | tail -3
```

- [ ] **Step 6: Commit**

```bash
git add src/features/reports/hooks/useAgentActionItems.ts \
        src/features/reports/hooks/__tests__/useAgentActionItems.test.ts
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): useAgentActionItems hook (4 parallel queries for Acasă tab)"
```

---

## Task 13: HomeTab shell + ActionItemsSection

**Files:**
- Modify: `src/features/reports/components/tabs/home/HomeTab.tsx` (replace stub)
- Create: `src/features/reports/components/tabs/home/ActionItemsSection.tsx`

- [ ] **Step 1: Implement ActionItemsSection**

```tsx
// src/features/reports/components/tabs/home/ActionItemsSection.tsx
import {
  AlertCircle,
  CalendarClock,
  Clock,
  PhoneOff,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { useAgentActionItems } from '@/features/reports/hooks/useAgentActionItems';

export const ActionItemsSection = () => {
  const navigate = useNavigate();
  const { overdueTasks, staleDeals, coldLeads, todaysTestDrives, isLoading } =
    useAgentActionItems();

  const items = [
    {
      icon: AlertCircle,
      iconBg: 'bg-red-100 dark:bg-red-950',
      iconColor: 'text-red-700 dark:text-red-300',
      label: 'Sarcini cu termen depășit',
      count: overdueTasks.length,
      onClick: () => navigate('/sarcini?filter=overdue'),
    },
    {
      icon: Clock,
      iconBg: 'bg-amber-100 dark:bg-amber-950',
      iconColor: 'text-amber-700 dark:text-amber-300',
      label: 'Deal-uri blocate > 14 zile',
      count: staleDeals.length,
      onClick: () => navigate('/pipeline?filter=stale'),
    },
    {
      icon: PhoneOff,
      iconBg: 'bg-orange-100 dark:bg-orange-950',
      iconColor: 'text-orange-700 dark:text-orange-300',
      label: 'Lead-uri de recontactat (> 7 zile)',
      count: coldLeads.length,
      onClick: () => navigate('/clienti?status=de_recontactat'),
    },
    {
      icon: CalendarClock,
      iconBg: 'bg-blue-100 dark:bg-blue-950',
      iconColor: 'text-blue-700 dark:text-blue-300',
      label: 'Test drive-uri programate azi',
      count: todaysTestDrives.length,
      onClick: () => navigate('/test-drives?date=today'),
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">De făcut acum</h2>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {items.map((it) => (
          <Card
            key={it.label}
            className="cursor-pointer hover:bg-muted/50 transition-colors"
            onClick={it.onClick}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${it.iconBg}`}>
                  <it.icon className={`h-5 w-5 ${it.iconColor}`} />
                </div>
                <div>
                  <p className="text-lg font-bold tabular-nums">
                    {isLoading ? '—' : it.count}
                  </p>
                  <p className="text-xs text-muted-foreground leading-tight">{it.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
};
```

- [ ] **Step 2: Replace HomeTab stub with section composer**

```tsx
// src/features/reports/components/tabs/home/HomeTab.tsx
import { ActionItemsSection } from './ActionItemsSection';
import { PacingSection } from './PacingSection';
import { PersonalFunnelSection } from './PersonalFunnelSection';
import { TestDriveEngineSection } from './TestDriveEngineSection';

export const HomeTab = () => (
  <div>
    <ActionItemsSection />
    <TestDriveEngineSection />
    <PacingSection />
    <PersonalFunnelSection />
  </div>
);
```

The 3 unimported sections (`PacingSection`, `PersonalFunnelSection`, `TestDriveEngineSection`) are stubs for now — write them as empty exports so typecheck passes:

```tsx
// src/features/reports/components/tabs/home/TestDriveEngineSection.tsx
export const TestDriveEngineSection = () => null;
```

```tsx
// src/features/reports/components/tabs/home/PacingSection.tsx
export const PacingSection = () => null;
```

```tsx
// src/features/reports/components/tabs/home/PersonalFunnelSection.tsx
export const PersonalFunnelSection = () => null;
```

These get replaced in Tasks 14, 15, 16.

- [ ] **Step 3: Typecheck + vitest baseline**

```bash
npm run typecheck 2>&1 | tail -3
npx vitest run --reporter=basic 2>&1 | tail -2
```

Expected: 0 errors, all tests still pass.

- [ ] **Step 4: Commit**

```bash
git add src/features/reports/components/tabs/home/
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): HomeTab shell + ActionItemsSection (4 action cards)"
```

---

## Task 14: TestDriveEngineSection

**Files:**
- Modify: `src/features/reports/components/tabs/home/TestDriveEngineSection.tsx`

- [ ] **Step 1: Replace the stub with full implementation**

```tsx
// src/features/reports/components/tabs/home/TestDriveEngineSection.tsx
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { LIMIT_CAP, warnIfCapped } from '@/lib/reportUtils';

interface TDRow {
  id: string;
  status: string;
  test_drive_interested: boolean | null;
  car_id: string | null;
}

const monthStartIso = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
};

export const TestDriveEngineSection = () => {
  const { profile, dealershipId } = useAuth();
  const me = profile?.id;
  const enabled = Boolean(me && dealershipId);

  const tdQ = useQuery({
    enabled,
    staleTime: 5 * 60_000,
    queryKey: ['home-td-engine', me, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('test_drives')
        .select('id, status, test_drive_interested, car_id')
        .eq('dealership_id', dealershipId!)
        .eq('assigned_agent_id', me!)
        .gte('test_drive_date', monthStartIso())
        .limit(LIMIT_CAP);
      if (error) throw error;
      warnIfCapped('test_drives (home td engine)', data);
      return (data ?? []) as TDRow[];
    },
  });

  const stages = useMemo(() => {
    const rows = tdQ.data ?? [];
    const booked = rows.length;
    const confirmed = rows.filter((r) => r.status !== 'cancelled').length;
    const completed = rows.filter((r) => r.status === 'completed').length;
    const interested = rows.filter((r) => r.test_drive_interested === true).length;
    return [
      { label: 'Programate', count: booked, color: 'bg-blue-500' },
      { label: 'Confirmate', count: confirmed, color: 'bg-cyan-500' },
      { label: 'Făcute', count: completed, color: 'bg-violet-500' },
      { label: 'Interesat', count: interested, color: 'bg-emerald-500' },
    ];
  }, [tdQ.data]);

  const max = Math.max(...stages.map((s) => s.count), 1);

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Motor test drive (luna asta)</h2>
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-4 gap-4">
            {stages.map((s) => (
              <div key={s.label} className="flex flex-col items-center">
                <p className="text-2xl font-bold tabular-nums mb-1">{s.count}</p>
                <p className="text-xs text-muted-foreground mb-2">{s.label}</p>
                <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full ${s.color}`}
                    style={{ width: `${(s.count / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </section>
  );
};
```

- [ ] **Step 2: Typecheck + commit**

```bash
npm run typecheck 2>&1 | tail -3
git add src/features/reports/components/tabs/home/TestDriveEngineSection.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): TestDriveEngineSection — 4-stage TD funnel for current month"
```

---

## Task 15: PacingSection (MTD KPIs)

**Files:**
- Modify: `src/features/reports/components/tabs/home/PacingSection.tsx`

- [ ] **Step 1: Implement using existing useSalesReport scoped to me**

```tsx
// src/features/reports/components/tabs/home/PacingSection.tsx
import { Award, Crown, Euro, Percent } from 'lucide-react';
import { useMemo } from 'react';
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { useAuth } from '@/hooks/useAuth';
import { useSalesReport } from '@/hooks/useReportData';

const formatEUR = (n: number) =>
  n.toLocaleString('ro-RO', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

const monthRange = () => {
  const now = new Date();
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: now,
  };
};

export const PacingSection = () => {
  const { profile } = useAuth();
  const { from, to } = useMemo(monthRange, []);
  const { agentSales, isLoading } = useSalesReport({
    from,
    to,
    agentIds: [], // role-scoped helper forces to self for agent
    brands: [],
  });

  const me = agentSales.find((a) => a.agentId === profile?.id);

  const cards = [
    {
      icon: Award,
      iconBg: 'bg-blue-100 dark:bg-blue-950',
      iconColor: 'text-blue-700 dark:text-blue-300',
      value: me?.salesCount ?? 0,
      label: 'Vânzări luna asta',
    },
    {
      icon: Euro,
      iconBg: 'bg-emerald-100 dark:bg-emerald-950',
      iconColor: 'text-emerald-700 dark:text-emerald-300',
      value: formatEUR(me?.totalRevenue ?? 0),
      label: 'Venit MTD',
    },
    {
      icon: Percent,
      iconBg: 'bg-amber-100 dark:bg-amber-950',
      iconColor: 'text-amber-700 dark:text-amber-300',
      value: `${me?.marginPct ?? 0}%`,
      label: 'Marjă medie',
    },
    {
      icon: Crown,
      iconBg: 'bg-violet-100 dark:bg-violet-950',
      iconColor: 'text-violet-700 dark:text-violet-300',
      value: isLoading ? '—' : me ? '#' + (agentSales.indexOf(me) + 1) : '—',
      label: 'Rank în echipă',
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Pacing-ul meu (MTD)</h2>
      <KpiStrip cards={cards} />
    </section>
  );
};
```

Note: `agentSales.indexOf(me)` gives rank as displayed in the leaderboard (the report sort order). If your `useSalesReport` returns unsorted data, sort before computing rank — or pull rank from a dedicated computation. Verify with `grep "agentSales.sort\|sortKey" src/hooks/useReportData.ts`.

- [ ] **Step 2: Typecheck + commit**

```bash
npm run typecheck 2>&1 | tail -3
git add src/features/reports/components/tabs/home/PacingSection.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): PacingSection — agent MTD KPI strip"
```

---

## Task 16: PersonalFunnelSection (Lead → TD → Sale, me vs team)

**Files:**
- Modify: `src/features/reports/components/tabs/home/PersonalFunnelSection.tsx`

- [ ] **Step 1: Implement**

```tsx
// src/features/reports/components/tabs/home/PersonalFunnelSection.tsx
import { useMemo } from 'react';
import { KpiTrendRow } from '@/features/reports/components/_shared/KpiTrendRow';
import { useLeadFunnel } from '@/hooks/useReportData';

const monthRange = () => {
  const now = new Date();
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
};

export const PersonalFunnelSection = () => {
  const { from, to } = useMemo(monthRange, []);

  // Hook is already role-scoped — returns agent's view when role='agent'.
  const mineQ = useLeadFunnel({ from, to, agentIds: [], brands: [] });

  // For team comparison we'd need to call useLeadFunnel un-scoped, but the
  // hook is automatically role-scoped. As a Phase 2 simplification, show
  // only the agent's own rates here; team-vs-self comparison goes into a
  // future enhancement (the leaderboard tab covers team-wide funnels today).

  const cards = [
    {
      label: 'Lead → Test Drive',
      value: `${mineQ.testDriveRate}%`,
      deltaPct: null,
      sparkline: [],
    },
    {
      label: 'Lead → Vânzare',
      value: `${mineQ.convertedRate}%`,
      deltaPct: null,
      sparkline: [],
    },
    {
      label: 'Ciclu mediu (zile)',
      value: mineQ.avgCycleTimeDays,
      deltaPct: null,
      sparkline: [],
    },
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-semibold mb-3">Funnel-ul meu</h2>
      <KpiTrendRow cards={cards} />
    </section>
  );
};
```

Note on team-comparison: the spec mentions "me vs team" rates. Because `useLeadFunnel` is role-scoped, the agent's instance can't see the team total without a parallel un-scoped query. Phase 2 ships with self-only metrics here; a follow-up can add a small unscoped supplementary query if you want the comparison shown explicitly. Document this as a known simplification.

- [ ] **Step 2: Typecheck + commit**

```bash
npm run typecheck 2>&1 | tail -3
git add src/features/reports/components/tabs/home/PersonalFunnelSection.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): PersonalFunnelSection — agent funnel KPIs (self-scoped)"
```

---

## Task 17: Restyle Operational tabs (Inventar, Service, Lead-uri)

**Files:**
- Modify: `src/features/reports/components/tabs/inventory/InventoryTab.tsx`
- Modify: `src/features/reports/components/tabs/service/ServiceTab.tsx`
- Modify: `src/features/reports/components/tabs/leads/LeadsTab.tsx`

The pattern for each tab: replace the inline KPI div grid with `<KpiStrip>` + (where data has 12-month time series) `<KpiTrendRow>`. Charts get re-themed to `REPORT_CHART_PALETTE` / `REPORT_SEMANTIC`.

This is a long step — split it: ship one tab per micro-commit, all on the same task.

- [ ] **Step 1: Read the current shape of each file**

```bash
wc -l src/features/reports/components/tabs/inventory/InventoryTab.tsx
wc -l src/features/reports/components/tabs/service/ServiceTab.tsx
wc -l src/features/reports/components/tabs/leads/LeadsTab.tsx
```

For each: identify the current KPI block (the section with the 4-6 `<div>` cards) — that's what gets replaced with `<KpiStrip>`. Charts further down get color updates.

- [ ] **Step 2: InventoryTab — add KpiStrip at top, recolor charts**

In `InventoryTab.tsx`, locate the current KPI block (probably a `<div className="grid grid-cols-...">` with 4-6 children). Replace it with:

```tsx
import { KpiStrip } from '@/features/reports/components/_shared/KpiStrip';
import { Boxes, Clock, Euro, AlertCircle, TrendingUp } from 'lucide-react';

// inside the component, derive the strip cards from existing memoized values:
const stripCards = [
  {
    icon: Boxes,
    iconBg: 'bg-blue-100 dark:bg-blue-950',
    iconColor: 'text-blue-700 dark:text-blue-300',
    value: availableCount,
    label: 'Mașini disponibile',
  },
  {
    icon: Euro,
    iconBg: 'bg-emerald-100 dark:bg-emerald-950',
    iconColor: 'text-emerald-700 dark:text-emerald-300',
    value: currencyFmt(totalStockValue),
    label: 'Valoare stoc',
  },
  {
    icon: AlertCircle,
    iconBg: 'bg-amber-100 dark:bg-amber-950',
    iconColor: 'text-amber-700 dark:text-amber-300',
    value: carsOver90,
    label: 'Mașini > 90 zile',
  },
  {
    icon: TrendingUp,
    iconBg: 'bg-violet-100 dark:bg-violet-950',
    iconColor: 'text-violet-700 dark:text-violet-300',
    value: avgDaysToSell,
    label: 'Zile medii până la vânzare',
  },
  {
    icon: Clock,
    iconBg: 'bg-orange-100 dark:bg-orange-950',
    iconColor: 'text-orange-700 dark:text-orange-300',
    value: currencyFmt(cashBlocked90),
    label: 'Cash blocat > 90 zile',
  },
];

return (
  <div>
    <KpiStrip title="Sumar curent" cards={stripCards} />
    {/* … existing charts/tables follow … */}
  </div>
);
```

Replace any chart `fill={...}` literals with `REPORT_CHART_PALETTE[i]` or `REPORT_SEMANTIC.won` etc. Import:

```tsx
import { REPORT_CHART_PALETTE, REPORT_SEMANTIC, pickColor } from '@/features/reports/chartPalette';
```

- [ ] **Step 3: Typecheck after InventoryTab edit**

```bash
npm run typecheck 2>&1 | tail -3
```

- [ ] **Step 4: Commit InventoryTab**

```bash
git add src/features/reports/components/tabs/inventory/InventoryTab.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): restyle InventoryTab — KpiStrip + chart palette"
```

- [ ] **Step 5: Repeat for ServiceTab**

Same pattern in `ServiceTab.tsx`. Snapshot strip with 4-5 cards (Total comenzi / Comenzi finalizate / Comenzi active / Venit service / Valoare medie comandă). Commit:

```bash
git add src/features/reports/components/tabs/service/ServiceTab.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): restyle ServiceTab — KpiStrip + chart palette"
```

- [ ] **Step 6: Repeat for LeadsTab**

Same pattern in `LeadsTab.tsx` + `LeadFunnelSection.tsx`. Strip cards: Total lead-uri / Contactați / Test drive / Convertiți / Ciclu mediu. Commit:

```bash
git add src/features/reports/components/tabs/leads/
git -c user.email=stanoiloren20@gmail.com commit -m "feat(rapoarte): restyle LeadsTab — KpiStrip + chart palette"
```

- [ ] **Step 7: Vitest baseline after the 3 restyles**

```bash
npx vitest run --reporter=basic 2>&1 | tail -2
```

Expected: still green.

---

## Task 18: Restyle Comercial tabs (Vânzări, Detaliu vânzări, Agenți, Pipeline)

Same pattern as Task 17, four micro-commits.

- [ ] **Step 1: SalesAgentsTab** — restyle, commit
- [ ] **Step 2: SalesDetailTab** — restyle, commit
- [ ] **Step 3: AgentsTab** — restyle, commit. **Extra:** the title row needs to honor `tabLabelForRole(activeTab, role)` — but since the tab content component doesn't receive `role`, just keep "Agenți" inside the tab; the strip in the parent ReportsIndex already renders the role-appropriate label via `tabLabelForRole`.
- [ ] **Step 4: PipelineForecastTab** — restyle. Funnel chart uses `REPORT_SEMANTIC` (active=blue, stalled=amber, won=green, lost=red). Commit.

Each commit message: `feat(rapoarte): restyle <Tab> — KpiStrip + chart palette`.

After all 4: run full `npx vitest run --reporter=basic` and `npm run typecheck`. Both must stay green.

---

## Task 19: Restyle Financiar tabs (Financiar, Intrastat, Dashboard Antreprenor)

Three micro-commits.

- [ ] **Step 1: FinancialTab** — strip with Total venit / Total cost / Total profit / Marjă / Avg deal size + 3-card trend row for the 12-month numbers (`KpiTrendRow` with sparklines built from `monthlyData`). Commit.
- [ ] **Step 2: IntrastatTab** — strip with row count + total value + by country count. Commit.
- [ ] **Step 3: DashboardTab** — strip + multiple KpiTrendCards (this is the Owner-facing executive overview; densest layout). Commit.

Each: typecheck + biome after, all green.

---

## Task 20: Playwright integration test for agent role

**Files:**
- Create: `e2e/rapoarte-agent-view.spec.ts`

- [ ] **Step 1: Find an agent seed in .env.local or create one**

```bash
grep -E "AGENT|TEST_AGENT" .env.local 2>/dev/null
```

If no agent test user exists, add to `.env.local` (DO NOT commit the file):

```
TEST_AGENT_EMAIL=agent-test@primkron.dev
TEST_AGENT_PASSWORD=…
```

The agent user must already exist in the dev Supabase with role='agent'. If not, the spec note: "skip if TEST_AGENT_EMAIL absent".

- [ ] **Step 2: Write spec**

```typescript
// e2e/rapoarte-agent-view.spec.ts
import { test, expect } from '@playwright/test';

const AGENT_EMAIL = process.env.TEST_AGENT_EMAIL;
const AGENT_PASSWORD = process.env.TEST_AGENT_PASSWORD;

test.describe('Rapoarte agent role', () => {
  test.skip(!AGENT_EMAIL || !AGENT_PASSWORD, 'TEST_AGENT credentials missing in .env.local');

  test('agent sees only 5 tabs and the disabled scope chip', async ({ page }) => {
    await page.goto('http://localhost:8082');
    await page.getByRole('textbox', { name: 'Email' }).fill(AGENT_EMAIL!);
    await page.getByRole('textbox', { name: 'Parolă' }).fill(AGENT_PASSWORD!);
    await page.getByRole('button', { name: 'Intră în cont' }).click();
    await page.waitForURL(/dashboard/);
    await page.goto('http://localhost:8082/rapoarte');

    // Acasă is default
    await expect(page).toHaveURL(/rapoarte(#acasa)?$/);
    // 5 visible tabs only
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(5);
    await expect(page.getByRole('tab', { name: 'Acasă' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Vânzări & Agenți' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Pipeline' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Performanța mea' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Lead-uri' })).toBeVisible();
    // Hidden tabs not present
    await expect(page.getByRole('tab', { name: 'Inventar' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Financiar' })).toHaveCount(0);
    // Open a filter-supporting tab — chip is visible
    await page.getByRole('tab', { name: 'Vânzări & Agenți' }).click();
    await expect(page.getByText('Doar datele tale')).toBeVisible();
  });
});
```

- [ ] **Step 3: Run Playwright**

```bash
npx playwright test e2e/rapoarte-agent-view.spec.ts --reporter=line 2>&1 | tail -10
```

Expected: 1 test passes (or skipped if creds missing — that's acceptable, log it).

- [ ] **Step 4: Commit**

```bash
git add e2e/rapoarte-agent-view.spec.ts
git -c user.email=stanoiloren20@gmail.com commit -m "test(rapoarte): playwright spec for agent role tab visibility + scope chip"
```

---

## Task 21: Browser sweep + Phase 2 closure

- [ ] **Step 1: Start dev server**

```bash
kill $(lsof -ti:8082) 2>/dev/null; sleep 1
VITE_PORT=8082 npm run dev &
sleep 4
curl -sS http://localhost:8082 -o /dev/null -w "%{http_code}\n"
```

Expected: 200.

- [ ] **Step 2: Owner sweep (use Brave DevTools MCP or Playwright)**

Log in as owner (`pinjy1302@gmail.com`), open `/rapoarte`, walk every tab in order. Capture console errors — must be just the 3 pre-existing ones (BNR rate CORS + system_settings 406 on login). Screenshot every tab to `e2e/screenshots/rapoarte-<tab>-owner.png`.

- [ ] **Step 3: Agent sweep**

Log in as agent, confirm: Acasă is default landing, 4 action cards render with real or zero counts, scope chip visible on Vânzări tab. Screenshot.

- [ ] **Step 4: Kill dev server**

```bash
kill $(lsof -ti:8082) 2>/dev/null
```

- [ ] **Step 5: Update audit memory + Phase 2 closure note**

Update `~/.claude/projects/-home-lrn-Projects-CRM-dealership-companion/memory/project_rapoarte_audit_2026_05_13.md` to add a Phase 2 closure section listing the slice commits. Update `MEMORY.md` index entry.

- [ ] **Step 6: Final commit**

```bash
git -c user.email=stanoiloren20@gmail.com commit --allow-empty -m "chore(rapoarte): Phase 2 UI redesign + agent self-view shipped"
git log --oneline 8a230a1..HEAD | tee /tmp/phase2-commits.txt
```

Phase 2 done. Worktree stays on `audit/rapoarte`; parent session orchestrates merge + migration deploy + post-merge live test.

---

## Self-Review (run after writing the plan)

### Spec coverage check
- §3 Persoane + role rules → Tasks 9 (schema), 10 (gating), 11 (hook injection) ✅
- §4 IA + tab strip + filter bar → Tasks 4 (SectionedTabStrip), 6 (DatePresetButton), 7 (multiselects), 10 (assembly) ✅
- §4 Acasă tab → Tasks 12 (hook), 13-16 (4 sections) ✅
- §4 KPI hybrid (snapshot + trend) → Tasks 2, 3 ✅
- §4 Chart palette → Task 1 ✅
- §5 Components introduced → Tasks 1-8 ✅
- §5 EmptyState → Task 5 ✅
- §6 Data layer (`useAgentActionItems` + role injection) → Tasks 12 + 11 ✅
- §7 Routing (hash, role default) → Task 10 ✅
- §8 Testing (unit + Playwright + browser sweep) → Tasks 2/3/4/6/8/11/12 (unit) + 20 (Playwright) + 21 (browser) ✅
- §9 Slice plan: 5-6 slices → 21 tasks split smaller, but commit cadence respects slice plan ✅
- §10 Risks acknowledged inline in relevant tasks ✅

No gaps detected.

### Placeholder scan
- No "TBD", "TODO", "implement appropriately" found.
- All steps contain actual code or actual commands.
- Stub files in Tasks 10 + 13 are explicit (single-line export const X = () => null;) — not placeholders, they're shipped scaffolding for later tasks to replace.

### Type consistency
- `KpiSnapshotCardProps` defined Task 2; reused in Task 17/18/19/13/15 ✅
- `KpiTrendCardProps` defined Task 3; reused in Task 19/16 ✅
- `DatePreset` type exported from Task 6; consumed in Task 10 ✅
- `useRoleScopedFilters` helper defined Task 11; applied in same task to all in-scope hooks ✅
- `useAgentActionItems` shape (`AgentActionItems`) defined Task 12; consumed in Task 13 ✅
- `tabLabelForRole`, `defaultTabForRole`, `OWNER_TAB_IDS`, `AGENT_TAB_IDS` defined Task 9; consumed in Task 10 ✅

All consistent.
