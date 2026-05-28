# Admin Redesign (Slice L) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the admin console (`admin.primkron.ro`) modern/airy/clear — left sidebar + full-width shell, de-duplicated Dealer Detail, design-system drift swept, and a Funcționalități page that shows each dealer's plan + effective feature access.

**Architecture:** Reuse the dealer CRM's shadcn `Sidebar` primitive + `ProtectedLayout` flex pattern for the admin shell. All visual changes stay within `DESIGN-SYSTEM.md`. Only L5 touches data (READ `subscription_plans` + one cleanup migration). Verification is typecheck + vitest regression + live browser on `admin.localhost:8080` (zero console errors), not unit tests — this is a visual redesign.

**Tech Stack:** React 18, TypeScript, shadcn/ui (`Sidebar`), TailwindCSS, next-themes, TanStack Query v5, Supabase, Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-05-28-admin-redesign-design.md` (c3eb130)

**Standing rules (every slice):**
- Commit author MUST be `stanoiloren20@gmail.com` (pass `-c user.email=...`).
- Per slice: `npm run typecheck` clean → `npx @biomejs/biome check --write <files>` → `npx vitest run` green (baseline 1257 passed | 1 skipped) → browser-verify on `http://admin.localhost:8080` (login: TEST_PLATINUM_* + TOTP from TEST_PLATINUM_TOTP_SECRET via the RFC-6238 helper in `scripts/enroll-test-mfa.mjs`) → confirm zero console errors → commit → push to `main`.
- Dev server already runs on :8080. `admin.localhost` bypasses Turnstile (fixed in `e44e6d8`).

---

## File Structure

- **Create** `src/components/layout/AdminSidebar.tsx` — admin left nav (mirrors `AppSidebar`, simplified: no feature-gating, theme toggle + ⌘K + logout in footer).
- **Modify** `src/components/layout/AdminLayout.tsx` — swap top-nav shell for `SidebarProvider` + flex + full-width `<main>`; keep ⌘K handler + `CommandPalette`.
- **Modify** `src/pages/admin/AdminDealerDetail.tsx` — delete duplicate Statistici sidebar, full-width tabs, gutter fix, spacing.
- **Modify** (L3 sweep) `src/components/admin/AdminPageHeader.tsx`, `AdminActivityFeed.tsx`, `AdminAlertsColumn.tsx`, `AdminKPIStrip.tsx`, `src/pages/admin/AdminDashboard.tsx`, `AdminReports.tsx`, `AdminSettings.tsx`.
- **Create** `src/hooks/useSubscriptionPlans.ts` (L5) — plan code/name/features[].
- **Modify** (L5) `src/hooks/useAdminData.ts` — add `current_plan_code` to `useAdminDealerships` (select embed + the `DealershipBasic` interface).
- **Modify** (L5) `src/pages/admin/AdminFeatures.tsx` — plan column + effective-state cells + legend.
- **Create** (L5) `supabase/migrations/20260528160000_drop_stale_automations_from_enterprise_plan.sql`.
- **Modify** (L4, parallel) 6 page files: `AdminDashboard.tsx`, `AdminDealers.tsx`, `AdminAuditLog.tsx`, `AdminReports.tsx`, `AdminDocumentUploads.tsx`, `AdminSettings.tsx`.

---

## Task L1: Admin shell — left sidebar + full-width

**Files:**
- Create: `src/components/layout/AdminSidebar.tsx`
- Modify: `src/components/layout/AdminLayout.tsx`

- [ ] **Step 1: Create `AdminSidebar.tsx`**

Mirror `AppSidebar.tsx`'s structure (shadcn `Sidebar collapsible="icon"`, `SidebarHeader` logo block lines 166–196, `SidebarFooter` dropdown lines 287–352) but simplified for admin. Full file:

```tsx
import {
  BarChart3,
  Building2,
  ChevronsUpDown,
  Cog,
  FileText,
  LayoutDashboard,
  LogOut,
  Moon,
  ScrollText,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { useLocation } from 'react-router-dom';
import logoDark from '@/assets/logos/logo-crown-dark.png';
import logoLight from '@/assets/logos/logo-crown-new.png';
import { NavLink } from '@/components/NavLink';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { useAuth } from '@/hooks/useAuth';

type AdminNavItem = { title: string; url: string; icon: typeof LayoutDashboard };

const workspaceItems: AdminNavItem[] = [
  { title: 'Dashboard', url: '/administrare', icon: LayoutDashboard },
];
const dealerItems: AdminNavItem[] = [
  { title: 'Dealeri', url: '/administrare/dealeri', icon: Building2 },
  { title: 'Documente', url: '/administrare/documente', icon: FileText },
  { title: 'Funcționalități', url: '/administrare/functionalitati', icon: Settings },
];
const opsItems: AdminNavItem[] = [
  { title: 'Audit Log', url: '/administrare/jurnal-audit', icon: ScrollText },
  { title: 'Rapoarte', url: '/administrare/rapoarte', icon: BarChart3 },
  { title: 'Setări', url: '/administrare/setari', icon: Cog },
];

export const AdminSidebar = ({ onOpenPalette }: { onOpenPalette: () => void }) => {
  const { setTheme, resolvedTheme } = useTheme();
  const { state } = useSidebar();
  const location = useLocation();
  const { signOut } = useAuth();
  const collapsed = state === 'collapsed';

  // `/administrare` is an exact match (else it'd match every sub-route);
  // others match prefix.
  const isActive = (path: string) =>
    path === '/administrare'
      ? location.pathname === path
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const renderItems = (items: AdminNavItem[]) =>
    items.map((item) => (
      <SidebarMenuItem key={item.url}>
        <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
          <NavLink
            to={item.url}
            className="flex items-center gap-3"
            activeClassName="bg-accent text-accent-foreground"
          >
            <item.icon className="h-[22px] w-[22px]" />
            <span className="font-medium flex-1">{item.title}</span>
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    ));

  return (
    <Sidebar collapsible="icon" className="border-r">
      <SidebarHeader className="border-b p-0 gap-0">
        {collapsed ? (
          <div className="group relative flex h-12 md:h-14 w-full items-center justify-center">
            <img
              src={resolvedTheme === 'dark' ? logoDark : logoLight}
              alt="PrimKron Admin"
              className="h-7 w-auto max-w-[40px] object-contain transition-opacity duration-150 group-hover:opacity-0"
            />
            <SidebarTrigger className="absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
          </div>
        ) : (
          <div className="flex h-12 md:h-14 w-full items-center justify-between px-3">
            <div className="flex items-center gap-2">
              <img
                src={resolvedTheme === 'dark' ? logoDark : logoLight}
                alt="PrimKron Admin"
                className="h-8 w-auto object-contain"
              />
              <span
                style={{ fontFamily: "'Montserrat', sans-serif" }}
                className="text-sm font-normal tracking-wide leading-none text-foreground/80"
              >
                PrimKron Admin
              </span>
            </div>
            <SidebarTrigger />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(workspaceItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Dealeri</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(dealerItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Operare</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>{renderItems(opsItems)}</SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenPalette} tooltip="Caută (⌘K)">
              <Search className="h-[22px] w-[22px]" />
              <span className="font-medium flex-1">Caută…</span>
              <kbd className="ml-auto inline-flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                ⌘K
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton tooltip="Cont admin">
                  <Settings className="h-[22px] w-[22px]" />
                  <span className="font-medium flex-1">Cont admin</span>
                  <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-[--radix-dropdown-menu-trigger-width] min-w-48 rounded-md"
                side={collapsed ? 'right' : 'top'}
                align="start"
                sideOffset={4}
              >
                <DropdownMenuItem
                  onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                >
                  {resolvedTheme === 'dark' ? (
                    <Sun className="mr-2 h-4 w-4" />
                  ) : (
                    <Moon className="mr-2 h-4 w-4" />
                  )}
                  {resolvedTheme === 'dark' ? 'Mod Luminos' : 'Mod Întunecat'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut()} className="text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />
                  Delogare
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};
```

- [ ] **Step 2: Rewrite `AdminLayout.tsx` to the sidebar shell**

Replace the entire file with the `ProtectedLayout` flex pattern (keep the ⌘K handler + `CommandPalette`; drop the top `<header>`). Note `defaultOpen` (expanded, per decision) and `SidebarInset` for the main column:

```tsx
import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { CommandPalette } from '@/components/admin/CommandPalette';
import { AdminSidebar } from '@/components/layout/AdminSidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

export const AdminLayout = () => {
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <SidebarProvider defaultOpen>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <div className="fixed inset-0 flex w-full overflow-hidden">
        <AdminSidebar onOpenPalette={() => setPaletteOpen(true)} />
        <main
          className="flex-1 overflow-auto bg-muted/30 px-3 pt-3 pb-3 md:px-6 md:pt-6 md:pb-6"
          style={{ scrollbarGutter: 'stable' }}
        >
          <Outlet />
        </main>
      </div>
    </SidebarProvider>
  );
};
```

- [ ] **Step 3: typecheck**

Run: `npm run typecheck`
Expected: no errors. (If `SidebarProvider`/`useSidebar` import path differs, match `AppSidebar.tsx` imports exactly.)

- [ ] **Step 4: biome**

Run: `npx @biomejs/biome check --write src/components/layout/AdminSidebar.tsx src/components/layout/AdminLayout.tsx`
Expected: clean (warnings on non-null only).

- [ ] **Step 5: vitest regression**

Run: `npx vitest run`
Expected: `1257 passed | 1 skipped`.

- [ ] **Step 6: Browser-verify**

On `http://admin.localhost:8080/administrare`: sidebar renders left (expanded, 3 groups: Workspace/Dealeri/Operare), content full-width, no top nav, ⌘K from footer opens palette, theme toggle flips light/dark, active item highlights, Delogare works. Collapse to icons via trigger → labels hidden, no clipping. Check console = zero errors. Test a deep route (`/administrare/dealeri/<id>`) — active state on "Dealeri".

- [ ] **Step 7: Commit + push**

```bash
git -c user.email=stanoiloren20@gmail.com add src/components/layout/AdminSidebar.tsx src/components/layout/AdminLayout.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(admin): left sidebar + full-width shell (Slice L1)"
git -c user.email=stanoiloren20@gmail.com push origin main
```

---

## Task L2: Dealer Detail — de-duplicate + full-width

**Files:**
- Modify: `src/pages/admin/AdminDealerDetail.tsx`

- [ ] **Step 1: Remove the right Statistici sidebar + the 2-column grid wrapper**

In `AdminDealerDetail.tsx`, the layout wraps `<Tabs>` + an `<aside>` in `<div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">`. Change it so the `<Tabs>` is the only child at full width: replace the grid wrapper opening tag with `<div className="min-w-0">` and DELETE the entire `<aside className="space-y-3"> … </aside>` block (the Statistici `Card` with `StatRow` rows). The `StatRow` helper function becomes unused — delete it too.

- [ ] **Step 2: Fix tab-strip gutter to match new shell padding**

The tab strip wrapper is `<div className="overflow-x-auto -mx-4 px-4 pb-1">`. The new `<main>` uses `px-3 md:px-6`, so change to `<div className="overflow-x-auto -mx-3 px-3 md:-mx-6 md:px-6 pb-1">` so the scroll strip bleeds to the content edges cleanly.

- [ ] **Step 3: Fix the sticky header gutter the same way**

The header is `<header className="sticky top-0 z-10 -mx-4 px-4 py-3 bg-background border-b">`. Change `-mx-4 px-4` → `-mx-3 px-3 md:-mx-6 md:px-6` to match shell padding.

- [ ] **Step 4: Spacing — `space-y-4` → `space-y-5` on the Tabs**

The `<Tabs defaultValue="overview" className="space-y-4 min-w-0">` → `className="space-y-5 min-w-0"`.

- [ ] **Step 5: typecheck + biome**

Run: `npm run typecheck`. NOTE (reviewer-verified): deleting the `<aside>` + `StatRow` does NOT free up `Users` / `FileText` / `ActivityIcon` — all three remain used by the `TABS` array and `KpiBox`. Do NOT pre-emptively remove those imports (would break the build). Only remove an import if tsc/biome actually flags it unused.
Run: `npx @biomejs/biome check --write src/pages/admin/AdminDealerDetail.tsx`

- [ ] **Step 6: vitest**

Run: `npx vitest run`
Expected: `1257 passed | 1 skipped`.

- [ ] **Step 7: Browser-verify**

On `/administrare/dealeri/<id>`: no right Statistici column; tabs span full width; tab strip scrolls cleanly to edges; sticky header spans full width; all 11 tabs still render (spot-check Overview, Plan & Billing). Console = zero errors.

- [ ] **Step 8: Commit + push**

```bash
git -c user.email=stanoiloren20@gmail.com add src/pages/admin/AdminDealerDetail.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(admin): full-width Dealer Detail, drop duplicate Statistici sidebar (Slice L2)"
git -c user.email=stanoiloren20@gmail.com push origin main
```

---

## Task L3: Design-system drift sweep (single mechanical commit)

**Files:** `AdminPageHeader.tsx`, `AdminActivityFeed.tsx`, `AdminAlertsColumn.tsx`, `AdminKPIStrip.tsx`, `AdminDashboard.tsx`, `AdminReports.tsx`, `AdminSettings.tsx`

- [ ] **Step 1: AdminPageHeader title size**

`src/components/admin/AdminPageHeader.tsx`: change the title class `text-xl font-bold` → `text-lg font-bold` (DESIGN-SYSTEM "Page title (header card)").

- [ ] **Step 2: AdminKPIStrip grid gap**

`src/components/admin/AdminKPIStrip.tsx` line ~24: `grid ... gap-2` → `gap-3`.

- [ ] **Step 3: AdminActivityFeed padding + item bg**

`src/components/admin/AdminActivityFeed.tsx`: outer card content `p-3` → `p-5`; activity item rows `bg-muted/40` → `bg-muted/50`.

- [ ] **Step 4: AdminAlertsColumn padding**

`src/components/admin/AdminAlertsColumn.tsx`: card content `p-3` → `p-5`.

- [ ] **Step 5: AdminDashboard grid gap**

`src/pages/admin/AdminDashboard.tsx` line ~60: the `grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4` → `gap-3`.

- [ ] **Step 6: AdminReports KPI cards → Card + typography + grid**

`src/pages/admin/AdminReports.tsx`:
- KPI grid (7 KPIs): the audit flagged `lg:grid-cols-7` as "too aggressive" on smaller screens, but a flat `lg:grid-cols-5` leaves a ragged 5+2 row. Use a responsive ladder that stays a clean single row only where there's room (admin is now full-width): `grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7`. (Wrapping rows are left-aligned and acceptable; this avoids cramming 7 across on a laptop.)
- Replace each KPI `<div className="rounded-md border bg-muted/30 px-3 py-2 text-center">…</div>` with `<Card><CardContent className="p-4 text-center">…</CardContent></Card>`. KPI value class `text-lg font-bold` → `text-base font-bold leading-tight tabular-nums`; label `text-xs text-muted-foreground` → add `leading-tight`.
- Table body cells: change the dealer-row `<td>` text from `text-sm` → `text-xs` (lines rendering `company_name`, counts, revenue).

- [ ] **Step 7: AdminSettings spacing**

`src/pages/admin/AdminSettings.tsx`: the General + Limits `<CardContent className="space-y-4">` → `space-y-5`; the grid `gap-6` → `gap-4`. NOTE: there are TWO identical `<CardContent className="space-y-4">` strings (General + Limits) — use `replace_all: true` on that exact string (the page-root `space-y-5` at the top is a different string and unaffected).

- [ ] **Step 8: typecheck + biome (all touched files)**

Run: `npm run typecheck`
Run: `npx @biomejs/biome check --write src/components/admin/AdminPageHeader.tsx src/components/admin/AdminActivityFeed.tsx src/components/admin/AdminAlertsColumn.tsx src/components/admin/AdminKPIStrip.tsx src/pages/admin/AdminDashboard.tsx src/pages/admin/AdminReports.tsx src/pages/admin/AdminSettings.tsx`

- [ ] **Step 9: vitest**

Run: `npx vitest run` → `1257 passed | 1 skipped`.

- [ ] **Step 10: Browser-verify**

Spot-check `/administrare` (KPI gaps, activity feed padding), `/administrare/rapoarte` (5-col KPI Cards, table text-xs), `/administrare/setari` (card spacing). Console = zero errors.

- [ ] **Step 11: Commit + push**

```bash
git -c user.email=stanoiloren20@gmail.com add src/components/admin/AdminPageHeader.tsx src/components/admin/AdminActivityFeed.tsx src/components/admin/AdminAlertsColumn.tsx src/components/admin/AdminKPIStrip.tsx src/pages/admin/AdminDashboard.tsx src/pages/admin/AdminReports.tsx src/pages/admin/AdminSettings.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "style(admin): sweep design-system spacing/typography drift (Slice L3)"
git -c user.email=stanoiloren20@gmail.com push origin main
```

---

## Task L5: Funcționalități — per-dealer plan + effective access

**Files:**
- Create: `src/hooks/useSubscriptionPlans.ts`
- Modify: `src/pages/admin/AdminFeatures.tsx`
- Create: `supabase/migrations/20260528160000_drop_stale_automations_from_enterprise_plan.sql`

- [ ] **Step 1: Add `current_plan_code` to `useAdminDealerships`**

Reviewer-confirmed: `useAdminDealerships` (`useAdminData.ts:367`) returns `DealershipBasic = {id, company_name, email}` — NO plan code. Add it using the embed pattern already proven in the same file (`useAdminData.ts:280-325`: `subscriptions(plan_id, status, subscription_plans(code))`). Steps:
- Extend the `DealershipBasic` interface with `current_plan_code: string | null`.
- In the select, embed `subscriptions(status, subscription_plans(code))`.
- Map each row: pick the active subscription (`status in ('trial','active','grace','suspended')`, latest) → `.subscription_plans.code`, else `null`. Set `current_plan_code`.
- This keeps the existing consumers working (additive field).

- [ ] **Step 2: Create `useSubscriptionPlans` hook**

```tsx
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SubscriptionPlanRow {
  id: string;
  code: string;
  name: string;
  features: string[];
}

export function useSubscriptionPlans() {
  return useQuery({
    queryKey: ['admin', 'subscription-plans'],
    queryFn: async (): Promise<SubscriptionPlanRow[]> => {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('id, code, name, features');
      if (error) throw error;
      return (data ?? []).map((p) => ({
        id: p.id,
        code: p.code as string, // code is the subscription_plan_type enum; widen for the map key
        name: p.name,
        // features is jsonb (Json | null); narrow via Array.isArray then cast
        features: Array.isArray(p.features) ? (p.features as unknown as string[]) : [],
      }));
    },
    staleTime: 60_000,
  });
}
```

- [ ] **Step 3: Add plan + effective-state logic to AdminFeatures**

In `AdminFeatures.tsx`:
- Import `useSubscriptionPlans` + `PLAN_LABEL` from `@/lib/planLabels`. Build `planFeatureSet: Map<string, Set<string>>` (plan code → its feature codes) from the hook:

```tsx
const { data: plans = [] } = useSubscriptionPlans();
const planFeatureSet = useMemo(() => {
  const m = new Map<string, Set<string>>();
  for (const p of plans) m.set(p.code, new Set(p.features));
  return m;
}, [plans]);
```

- Each dealer row now carries `current_plan_code` (from Step 1). Define the effective-state resolver (place near `enabledMap`):

```tsx
type CellState = 'plan' | 'override_on' | 'override_off' | 'unavailable';

const cellState = (dealerId: string, planCode: string | null, code: string): CellState => {
  const override = enabledMap.get(`${dealerId}::${code}`); // boolean | undefined
  const planGrants = !!planCode && (planFeatureSet.get(planCode)?.has(code) ?? false);
  if (override === true) return planGrants ? 'plan' : 'override_on';
  if (override === false) return 'override_off';
  return planGrants ? 'plan' : 'unavailable';
};
```

(Note: an override row that merely re-affirms the plan shows as `'plan'`; only a true beyond-plan enable shows `'override_on'`.)

- [ ] **Step 4: Render plan column + cell visuals + legend**

- Add a **Plan badge** in the sticky left dealer column (next to company name). Reuse the canonical `PLAN_LABEL` from `@/lib/planLabels` (keyed by plan code → Silver/Gold/Platinum), consistent with AdminDealerDetail: `<Badge variant="outline" className="text-[10px]">{d.current_plan_code ? (PLAN_LABEL[d.current_plan_code] ?? d.current_plan_code) : '—'}</Badge>`.
- Replace the current cell (a checkbox/switch) with a state-aware visual. Keep the existing toggle interaction (writes override via `toggleFeature`), but style by `cellState`:
  - `plan` → green check + tiny "plan" caption
  - `override_on` → blue/emerald check + "manual" caption
  - `override_off` → red ✗ + "blocat" caption
  - `unavailable` → muted ✗
- Add a one-row **legend** above the matrix card explaining the 4 states (use the same color chips).

- [ ] **Step 5: Write the cleanup migration**

`supabase/migrations/20260528160000_drop_stale_automations_from_enterprise_plan.sql`:

```sql
-- module.automations was removed from feature_definitions in Slice A
-- (20260528100000) but lingered in the enterprise plan's features jsonb.
-- Drop it so plan feature-sets match the live catalog.
UPDATE public.subscription_plans
SET features = features - 'module.automations'
WHERE code = 'enterprise'
  AND features ? 'module.automations';
```

- [ ] **Step 6: Apply migration via Supabase MCP**

Use `mcp__supabase__apply_migration` (name `drop_stale_automations_from_enterprise_plan`, the SQL above). Verify: `SELECT features FROM subscription_plans WHERE code='enterprise'` no longer contains `module.automations` (expect 8 entries).

- [ ] **Step 7: typecheck + biome**

Run: `npm run typecheck`
Run: `npx @biomejs/biome check --write src/hooks/useSubscriptionPlans.ts src/pages/admin/AdminFeatures.tsx`

- [ ] **Step 8: vitest**

Run: `npx vitest run` → `1257 passed | 1 skipped`.

- [ ] **Step 9: Browser-verify**

On `/administrare/functionalitati`: each dealer row shows its plan badge (Silver/Gold/Platinum). A Gold dealer with NO overrides shows the 6 plan modules as green "plan" ✓ (NOT all-off). Toggling a cell flips override and the caption changes (plan→manual / blocat). Legend visible. Console = zero errors.

- [ ] **Step 10: Commit + push**

```bash
git -c user.email=stanoiloren20@gmail.com add src/hooks/useSubscriptionPlans.ts src/pages/admin/AdminFeatures.tsx supabase/migrations/20260528160000_drop_stale_automations_from_enterprise_plan.sql
git -c user.email=stanoiloren20@gmail.com commit -m "feat(admin): Funcționalități shows plan + effective access per dealer (Slice L5)"
git -c user.email=stanoiloren20@gmail.com push origin main
```

---

## Task L4: Per-page polish (parallel workflow, worktree per page)

**Files (one worktree-isolated agent each):**
`AdminDashboard.tsx`, `AdminDealers.tsx`, `AdminAuditLog.tsx`, `AdminReports.tsx`, `AdminDocumentUploads.tsx`, `AdminSettings.tsx`.

Per-page change set (each agent applies ONLY its file):
- Tables: wrap in `<div className="rounded-md border overflow-auto">` if not already, and cap content at `max-w-7xl` on the page root where it's text/table-heavy (NOT AdminFeatures — that's L5 and full-bleed matrix).
- Filter rows / empty states aligned to the Customers gold standard (icon `h-12 w-12`, title `text-lg font-semibold`, `py-16 text-center` empty wrappers).
- Keep all behavior identical — visual only.

- [ ] **Step 1: Author + run the L4 workflow**

Author a Workflow script: use `parallel()` with one agent per page, each `agent(..., { isolation: 'worktree', schema })`, instructed to (a) read its file + DESIGN-SYSTEM.md, (b) apply ONLY the polish change set above, (c) run `npm run typecheck` in its worktree, (d) return a summary of edits. Schema: `{ page, file, edits: string[], typecheckClean: boolean }`. (The Workflow harness IS available in this environment — it ran the 9-agent `admin-redesign-audit`. FALLBACK if unavailable: do the 6 pages sequentially inline, one commit each — they're independent visual-only edits, so order doesn't matter.)

- [ ] **Step 2: Review each worktree diff, merge clean ones**

For each returned worktree, `git diff` the page file, confirm visual-only + typecheck clean, and merge into `main` (cherry-pick / apply). Skip + redo any agent whose typecheck failed.

- [ ] **Step 3: Full gate after merge**

Run: `npm run typecheck` → clean.
Run: `npx @biomejs/biome check --write <the 6 files>`.
Run: `npx vitest run` → `1257 passed | 1 skipped`.

- [ ] **Step 4: Browser-verify EACH of the 6 pages**

`/administrare` (dashboard), `/administrare/dealeri`, `/administrare/jurnal-audit`, `/administrare/rapoarte`, `/administrare/documente`, `/administrare/setari` — each renders, tables wrapped + capped, no overflow on wide viewport, console zero errors.

- [ ] **Step 5: Commit + push**

```bash
git -c user.email=stanoiloren20@gmail.com add src/pages/admin/AdminDashboard.tsx src/pages/admin/AdminDealers.tsx src/pages/admin/AdminAuditLog.tsx src/pages/admin/AdminReports.tsx src/pages/admin/AdminDocumentUploads.tsx src/pages/admin/AdminSettings.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "style(admin): per-page polish — table wrappers + width caps + empty states (Slice L4)"
git -c user.email=stanoiloren20@gmail.com push origin main
```

---

## Verification (whole feature)

- All 5 slices pushed to `main`, each browser-verified with zero console errors.
- `npm run typecheck` clean; `npx vitest run` `1257 passed | 1 skipped` throughout.
- Migration `20260528160000` live (enterprise plan features = 8, no `module.automations`).
- Dark mode toggles; sidebar collapse works; no layout regression on dealer CRM (untouched).
