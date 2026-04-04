# Phase 1: Detail Page Shared Components — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract the L-frame detail page pattern from CustomerDetailsPage + CarDetailSidebar into 5 reusable shared components, then refactor Customer to consume them — pixel-perfect, zero regressions.

**Architecture:** Create `src/components/detail-pages/` with config-driven components that accept domain-specific data via props/generics. Each module will pass its own sidebar sections, KPI configs, header actions, and tab content. The shared components own layout + navigation + chrome; the module owns data + content.

**Tech Stack:** React 18, TypeScript, TailwindCSS, shadcn/ui (Sheet, Tabs, Select, DropdownMenu, Button, Card, Skeleton), react-router-dom (useLocation, useNavigate), localStorage for sidebar persistence.

---

## File Structure

```
src/components/detail-pages/           # NEW directory
├── DetailPageLayout.tsx               # L-frame shell: padding removal + header slot + sidebar + content
├── DetailPageHeader.tsx               # Sticky header: back arrow, title, status, actions
├── DetailPageSidebar.tsx              # Left sidebar (desktop collapsible + mobile Sheet)
├── DetailPageKPIs.tsx                 # Config-driven KPI card grid
├── useDetailPageTabs.ts              # Hash-based tab navigation hook
└── index.ts                          # Barrel export

src/pages/customers/CustomerDetailsPage.tsx  # MODIFY — consume shared components
```

**Reference files (read-only, clone from):**
- `src/pages/customers/CustomerDetailsPage.tsx:186-250` — padding removal, sidebar collapse
- `src/pages/customers/CustomerDetailsPage.tsx:530-750` — header + sidebar markup
- `src/pages/customers/CustomerDetailsPage.tsx:829-886` — KPI + tabs area
- `src/components/cars/detail/CarDetailSidebar.tsx` — extracted sidebar (237 lines, best template)
- `src/components/cars/detail/CarDetailHeader.tsx` — extracted header (347 lines)
- `src/components/cars/detail/CarDetailKPIs.tsx` — extracted KPIs (374 lines)
- `src/components/customers/CustomerDetailKPIs.tsx` — customer KPIs with tab-switching

---

## Task 1: Create `useDetailPageTabs` hook

**Files:**
- Create: `src/components/detail-pages/useDetailPageTabs.ts`

This is the foundation — every other component depends on tab state.

- [ ] **Step 1: Create the hook file**

```typescript
// src/components/detail-pages/useDetailPageTabs.ts
import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

interface UseDetailPageTabsOptions {
  validTabs: string[];
  defaultTab?: string; // defaults to 'info'
}

interface UseDetailPageTabsReturn {
  activeTab: string;
  changeTab: (tab: string) => void;
}

export function useDetailPageTabs({
  validTabs,
  defaultTab = 'info',
}: UseDetailPageTabsOptions): UseDetailPageTabsReturn {
  const location = useLocation();
  const navigate = useNavigate();

  const hashTab = location.hash.replace('#', '');
  const activeTab = validTabs.includes(hashTab) ? hashTab : defaultTab;

  const changeTab = useCallback(
    (tab: string) => {
      navigate(`#${tab}`, { replace: true });
    },
    [navigate],
  );

  // Initialize URL with default hash if no hash present
  useEffect(() => {
    if (!location.hash) {
      navigate(`#${defaultTab}`, { replace: true });
    }
  }, [location.hash, navigate, defaultTab]);

  return { activeTab, changeTab };
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/useDetailPageTabs.ts
git commit -m "feat(detail-pages): add useDetailPageTabs hook — hash-based tab navigation"
```

---

## Task 2: Create `DetailPageSidebar`

**Files:**
- Create: `src/components/detail-pages/DetailPageSidebar.tsx`

Clone from `src/components/cars/detail/CarDetailSidebar.tsx` (237 lines) — it's already well-extracted. Changes: rename `Car` prefix → generic, add `storageKey` prop, export types from shared location, export Desktop/Mobile separately for use in DetailPageLayout.

- [ ] **Step 1: Create the sidebar component**

```typescript
// src/components/detail-pages/DetailPageSidebar.tsx
import { useState } from 'react';
import { ChevronDown, X, LayoutDashboard } from 'lucide-react';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────

export interface SidebarItem {
  id: string;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  count?: number;
  alertCount?: number;
}

export interface SidebarSection {
  key: string;
  label: string;
  items: SidebarItem[];
}

export interface DetailPageSidebarProps {
  sections: SidebarSection[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  /** localStorage key for collapsed state. Each module uses its own key. */
  storageKey: string;
}

// ── Helpers ────────────────────────────────────────────────────────

function loadCollapsed(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCollapsed(key: string, state: Record<string, boolean>) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore
  }
}

// ── Shared badge rendering ─────────────────────────────────────────

function CountBadges({ count, alertCount }: { count?: number; alertCount?: number }) {
  return (
    <span className="flex items-center gap-1">
      {count != null && count > 0 && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground">
          {count}
        </span>
      )}
      {alertCount != null && alertCount > 0 && (
        <span className="text-[10px] font-medium min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground">
          {alertCount}
        </span>
      )}
    </span>
  );
}

// ── Shared tab button ──────────────────────────────────────────────

function TabButton({
  id,
  label,
  Icon,
  count,
  alertCount,
  activeTab,
  onClick,
}: SidebarItem & { activeTab: string; onClick: () => void }) {
  const isActive = activeTab === id;
  return (
    <button
      key={id}
      type="button"
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'w-full flex items-center justify-between gap-2 py-2 px-2 text-sm transition-colors rounded-md',
        isActive
          ? 'bg-primary/[0.07] text-primary font-medium'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <span className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        {label}
      </span>
      <CountBadges count={count} alertCount={alertCount} />
    </button>
  );
}

// ── Desktop Sidebar ────────────────────────────────────────────────

function DesktopSidebar({ sections, activeTab, onTabChange, storageKey }: DetailPageSidebarProps) {
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() =>
    loadCollapsed(storageKey),
  );

  function toggleSection(key: string) {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveCollapsed(storageKey, next);
      return next;
    });
  }

  return (
    <div className="hidden lg:flex flex-col w-44 shrink-0 border-r bg-background">
      <nav className="sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto">
        {sections.map((section, sIdx) => (
          <div key={section.key}>
            {sIdx > 0 && <hr className="border-border" />}
            <button
              type="button"
              onClick={() => toggleSection(section.key)}
              className={cn(
                'w-full flex items-center justify-between px-0 py-4 text-xs font-semibold uppercase tracking-wider transition-colors',
                collapsedSections[section.key]
                  ? 'text-muted-foreground hover:text-foreground'
                  : 'text-foreground',
              )}
            >
              {section.label}
              <ChevronDown
                className={cn(
                  'h-3 w-3 transition-transform duration-200',
                  collapsedSections[section.key] && '-rotate-90',
                )}
              />
            </button>
            <div
              className={cn(
                'overflow-hidden transition-all duration-200 ease-in-out',
                collapsedSections[section.key] ? 'max-h-0 opacity-0' : 'max-h-60 opacity-100',
              )}
            >
              <div className="space-y-1 px-2 pb-3">
                {section.items.map((item) => (
                  <TabButton
                    key={item.id}
                    {...item}
                    activeTab={activeTab}
                    onClick={() => onTabChange(item.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

// ── Mobile Nav (drawer trigger + Sheet) ────────────────────────────

function MobileNav({ sections, activeTab, onTabChange }: Omit<DetailPageSidebarProps, 'storageKey'>) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeItem = sections.flatMap((s) => s.items).find((i) => i.id === activeTab);
  const ActiveIcon = activeItem?.Icon || LayoutDashboard;

  return (
    <div className="lg:hidden shrink-0 border-b bg-background px-3 py-2">
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 w-full h-9 px-3 rounded-md border border-border/60 bg-muted/30 hover:bg-muted/50 transition-colors"
          >
            <ActiveIcon className="h-4 w-4 text-primary shrink-0" />
            <span className="text-sm font-medium">{activeItem?.label || 'Info'}</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
          </button>
        </SheetTrigger>
        <SheetContent
          side="left"
          className="w-64 p-0 [&>button:last-child]:hidden"
          aria-describedby={undefined}
        >
          <SheetHeader className="flex flex-row items-center justify-between px-4 pt-4 pb-2 border-b space-y-0">
            <SheetTitle className="text-sm font-semibold">Navigare</SheetTitle>
            <SheetClose asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7 rounded-full">
                <X className="h-4 w-4" />
                <span className="sr-only">Închide</span>
              </Button>
            </SheetClose>
          </SheetHeader>
          <nav className="flex flex-col py-2 px-3 overflow-y-auto">
            {sections.map((section, sIdx) => (
              <div key={section.key}>
                {sIdx > 0 && <hr className="border-border my-1" />}
                <div className="px-1 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {section.label}
                </div>
                <div className="space-y-0.5">
                  {section.items.map((item) => (
                    <TabButton
                      key={item.id}
                      {...item}
                      activeTab={activeTab}
                      onClick={() => {
                        onTabChange(item.id);
                        setMobileNavOpen(false);
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// ── Public exports ─────────────────────────────────────────────────

export { DesktopSidebar as DetailPageDesktopSidebar };
export { MobileNav as DetailPageMobileNav };

/** Convenience wrapper that renders both. Use the individual exports when they
 *  must live in different DOM positions (e.g. inside DetailPageLayout). */
export function DetailPageSidebar(props: DetailPageSidebarProps) {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileNav {...props} />
    </>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/DetailPageSidebar.tsx
git commit -m "feat(detail-pages): add DetailPageSidebar — collapsible desktop nav + mobile Sheet"
```

---

## Task 3: Create `DetailPageKPIs`

**Files:**
- Create: `src/components/detail-pages/DetailPageKPIs.tsx`

Config-driven KPI grid. Each module passes `Record<string, KPICard[]>` keyed by tab hash. The component picks the right config based on `activeTab`, falling back to `'default'` or the first key.

- [ ] **Step 1: Create the KPI component**

```typescript
// src/components/detail-pages/DetailPageKPIs.tsx
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

// ── Types ──────────────────────────────────────────────────────────

export interface KPICardConfig {
  label: string;
  value: string;
  icon: LucideIcon;
  iconBg: string;   // e.g. 'bg-blue-100 dark:bg-blue-950'
  iconColor: string; // e.g. 'text-blue-600'
  onClick?: () => void;
}

interface DetailPageKPIsProps {
  activeTab: string;
  configs: Record<string, KPICardConfig[]>;
}

// ── Color presets (shared across modules) ──────────────────────────

export const kpiColors = {
  blue: { bg: 'bg-blue-100 dark:bg-blue-950', text: 'text-blue-600' },
  rose: { bg: 'bg-rose-100 dark:bg-rose-950', text: 'text-rose-600' },
  emerald: { bg: 'bg-emerald-100 dark:bg-emerald-950', text: 'text-emerald-600' },
  amber: { bg: 'bg-amber-100 dark:bg-amber-950', text: 'text-amber-600' },
  green: { bg: 'bg-green-100 dark:bg-green-950', text: 'text-green-600' },
  purple: { bg: 'bg-purple-100 dark:bg-purple-950', text: 'text-purple-600' },
  red: { bg: 'bg-red-100 dark:bg-red-950', text: 'text-red-600' },
} as const;

// ── Component ──────────────────────────────────────────────────────

export function DetailPageKPIs({ activeTab, configs }: DetailPageKPIsProps) {
  const kpis = configs[activeTab] ?? configs.default ?? Object.values(configs)[0];
  if (!kpis || kpis.length === 0) return null;

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        const isClickable = !!kpi.onClick;
        return (
          <Card
            key={kpi.label}
            className={isClickable ? 'cursor-pointer hover:shadow-md transition-shadow' : 'transition-shadow'}
            onClick={kpi.onClick}
          >
            <CardContent className="pt-4 pb-4 px-4">
              <div className="flex items-center gap-3">
                <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                  <Icon className={`h-5 w-5 ${kpi.iconColor}`} />
                </div>
                <div>
                  <p className="text-base font-bold leading-tight tabular-nums">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/DetailPageKPIs.tsx
git commit -m "feat(detail-pages): add DetailPageKPIs — config-driven KPI card grid"
```

---

## Task 4: Create `DetailPageHeader`

**Files:**
- Create: `src/components/detail-pages/DetailPageHeader.tsx`

Generalized from CustomerDetailsPage:532-673 and CarDetailHeader. Provides the sticky header with: back arrow, title slot (ReactNode), status dropdown, primary action button, secondary actions dropdown, and a MoreVertical delete action.

- [ ] **Step 1: Create the header component**

```typescript
// src/components/detail-pages/DetailPageHeader.tsx
import type { ReactNode } from 'react';
import { ArrowLeft, ChevronDown, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

// ── Types ──────────────────────────────────────────────────────────

export interface StatusOption {
  value: string;
  label: string;
  /** Tailwind color class for the trigger, e.g. 'bg-green-100 text-green-700 ...' */
  triggerClass: string;
}

export interface HeaderAction {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  /** Hide this action when status is NOT in this list. Undefined = always visible. */
  visibleStatuses?: string[];
}

export interface DetailPageHeaderProps {
  /** Route to navigate back to, e.g. '/customers' */
  backTo: string;
  backLabel?: string;
  /** Content rendered between back arrow and actions. Typically title + badges. */
  identity: ReactNode;
  /** Current status value */
  status: string;
  statusOptions: StatusOption[];
  onStatusChange: (value: string) => void;
  isStatusDisabled?: boolean;
  /** Primary action button (e.g. "Editează", "Finalizează") */
  primaryAction?: {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    disabled?: boolean;
  };
  /** Actions shown in the "Acțiuni" dropdown */
  secondaryActions?: HeaderAction[];
  /** Optional extra elements between status and actions (e.g. phone/email buttons) */
  extraControls?: ReactNode;
  /** Optional contextual alerts rendered below the header row */
  alerts?: ReactNode;
}

// ── Component ──────────────────────────────────────────────────────

export function DetailPageHeader({
  backTo,
  backLabel = 'Înapoi',
  identity,
  status,
  statusOptions,
  onStatusChange,
  isStatusDisabled,
  primaryAction,
  secondaryActions = [],
  extraControls,
  alerts,
}: DetailPageHeaderProps) {
  const navigate = useNavigate();

  const currentOption = statusOptions.find((s) => s.value === status) ?? statusOptions[0];

  // Split: non-destructive actions + destructive (always last)
  const visibleActions = secondaryActions.filter(
    (a) => !a.visibleStatuses || a.visibleStatuses.includes(status),
  );
  const normalActions = visibleActions.filter((a) => !a.destructive);
  const destructiveActions = visibleActions.filter((a) => a.destructive);

  return (
    <div className="sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40 flex flex-col gap-3">
      {/* ── Header row ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Identity */}
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => navigate(backTo)}
            aria-label={backLabel}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          {identity}
        </div>

        {/* Actions — grouped right */}
        <div className="flex items-center gap-2 shrink-0">
          {extraControls}

          {extraControls && <Separator orientation="vertical" className="h-5 mx-1" />}

          {/* Status select */}
          <Select
            value={status}
            onValueChange={(value) => {
              onStatusChange(value);
              const opt = statusOptions.find((s) => s.value === value);
              if (opt) toast.success('Status actualizat', { description: opt.label });
            }}
            disabled={isStatusDisabled}
          >
            <SelectTrigger
              className={cn(
                'w-[160px] h-8 text-sm px-3 gap-1.5 border rounded-md font-medium whitespace-nowrap',
                currentOption?.triggerClass,
              )}
              aria-label="Status"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Acțiuni dropdown */}
          {visibleActions.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-8 text-sm gap-1.5">
                  <Zap className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Acțiuni</span>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {normalActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <DropdownMenuItem
                      key={action.label}
                      className="gap-2 text-sm"
                      disabled={action.disabled}
                      onSelect={action.onClick}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {action.label}
                    </DropdownMenuItem>
                  );
                })}
                {destructiveActions.length > 0 && normalActions.length > 0 && (
                  <DropdownMenuSeparator />
                )}
                {destructiveActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <DropdownMenuItem
                      key={action.label}
                      className="gap-2 text-sm text-destructive focus:text-destructive"
                      disabled={action.disabled}
                      onSelect={action.onClick}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {action.label}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Primary action */}
          {primaryAction && (
            <Button
              variant="default"
              size="sm"
              className="h-8 text-sm gap-1.5"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
            >
              <primaryAction.icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{primaryAction.label}</span>
            </Button>
          )}
        </div>
      </div>

      {/* ── Contextual alerts ── */}
      {alerts && <div className="flex flex-col gap-2 empty:hidden">{alerts}</div>}
    </div>
  );
}
```

**Design decisions:**
- `identity` is ReactNode — Customer passes `<CustomerTypeBadge /> + <h1>`, Service passes `<h1> + <span>#CMD-123</span>`. Full flexibility, no forced structure.
- `secondaryActions` includes destructive items (Șterge) — they auto-sort to bottom with separator. No separate MoreVertical menu needed (spec says "No ⋮ dropdown — Actions dropdown includes Șterge as last item").
- `extraControls` slot for module-specific elements (Customer's phone/email buttons, Car's VIN copy).
- `alerts` slot for contextual banners (reservation, overdue, etc.).
- Status dropdown uses `triggerClass` (full Tailwind class string) instead of a color name — more flexible, each module defines its own color mapping.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/DetailPageHeader.tsx
git commit -m "feat(detail-pages): add DetailPageHeader — sticky header with status, actions, slots"
```

---

## Task 5: Create `DetailPageLayout`

**Files:**
- Create: `src/components/detail-pages/DetailPageLayout.tsx`

The L-frame shell that ties everything together. Handles:
1. Main padding removal (edge-to-edge, from CustomerDetailsPage:186-217)
2. Loading skeleton state
3. Error/404 state
4. L-frame structure: header slot → body (sidebar + scrollable content with KPIs + tabs)

**Why Desktop/Mobile must be separate imports:** In CustomerDetailsPage, the desktop sidebar is a sibling of the main content column (inside the flex body), while the mobile nav bar is a child of the main content column. A single component can't be in two DOM positions. So `DetailPageLayout` imports `DetailPageDesktopSidebar` and `DetailPageMobileNav` individually (exported from Task 2's sidebar).

- [ ] **Step 1: Create the layout component**

```typescript
// src/components/detail-pages/DetailPageLayout.tsx
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorCard } from '@/components/ui/error-card';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import {
  DetailPageDesktopSidebar,
  DetailPageMobileNav,
  type SidebarSection,
} from './DetailPageSidebar';
import { DetailPageKPIs, type KPICardConfig } from './DetailPageKPIs';

// ── Types ──────────────────────────────────────────────────────────

export interface DetailPageTab {
  id: string;
  content: ReactNode;
}

interface DetailPageLayoutProps {
  /** Loading state — shows skeleton */
  isLoading: boolean;
  /** Whether the entity was found. If false after loading, shows 404. */
  entityExists: boolean;
  /** Route to redirect to on 404, e.g. '/customers' */
  notFoundRedirect: string;
  /** Message shown on 404 */
  notFoundMessage: string;

  /** The sticky header (DetailPageHeader or custom) */
  header: ReactNode;

  /** Sidebar config */
  sidebarSections: SidebarSection[];
  sidebarStorageKey: string;

  /** Tab state from useDetailPageTabs */
  activeTab: string;
  onTabChange: (tab: string) => void;

  /** KPI configs keyed by tab. Pass empty object to hide KPIs. */
  kpiConfigs: Record<string, KPICardConfig[]>;

  /** Alternative: render a custom KPI component instead of config-driven KPIs.
   *  When provided, `kpiConfigs` is ignored. */
  kpiSlot?: ReactNode;

  /** Tab content panels */
  tabs: DetailPageTab[];
}

// ── Component ──────────────────────────────────────────────────────

export function DetailPageLayout({
  isLoading,
  entityExists,
  notFoundRedirect,
  notFoundMessage,
  header,
  sidebarSections,
  sidebarStorageKey,
  activeTab,
  onTabChange,
  kpiConfigs,
  kpiSlot,
  tabs,
}: DetailPageLayoutProps) {
  const navigate = useNavigate();

  // Remove main padding for edge-to-edge L-frame
  const mainStyleRef = useRef<{
    top: string;
    right: string;
    bottom: string;
    left: string;
    scrollbarGutter: string;
  } | null>(null);

  useEffect(() => {
    const mainEl = document.querySelector('main') as HTMLElement | null;
    if (!mainEl) return;
    mainStyleRef.current = {
      top: mainEl.style.paddingTop,
      right: mainEl.style.paddingRight,
      bottom: mainEl.style.paddingBottom,
      left: mainEl.style.paddingLeft,
      scrollbarGutter: mainEl.style.scrollbarGutter,
    };
    mainEl.style.paddingTop = '0';
    mainEl.style.paddingRight = '0';
    mainEl.style.paddingBottom = '0';
    mainEl.style.paddingLeft = '0';
    mainEl.style.scrollbarGutter = 'auto';
    return () => {
      if (!mainStyleRef.current) return;
      mainEl.style.paddingTop = mainStyleRef.current.top;
      mainEl.style.paddingRight = mainStyleRef.current.right;
      mainEl.style.paddingBottom = mainStyleRef.current.bottom;
      mainEl.style.paddingLeft = mainStyleRef.current.left;
      mainEl.style.scrollbarGutter = mainStyleRef.current.scrollbarGutter;
    };
  }, []);

  // ── Loading ──
  if (isLoading) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // ── 404 ──
  if (!entityExists) {
    return (
      <ErrorCard message={notFoundMessage} onRetry={() => navigate(notFoundRedirect)} />
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* ── Sticky Header ── */}
      {header}

      {/* ── Body: sidebar + main content ── */}
      <div className="flex flex-1 min-h-0 overflow-x-clip">
        {/* Desktop sidebar */}
        <DetailPageDesktopSidebar
          sections={sidebarSections}
          activeTab={activeTab}
          onTabChange={onTabChange}
          storageKey={sidebarStorageKey}
        />

        {/* Main content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile nav trigger */}
          <DetailPageMobileNav
            sections={sidebarSections}
            activeTab={activeTab}
            onTabChange={onTabChange}
          />

          {/* Scrollable content */}
          <div
            className="flex-1 min-h-0 overflow-y-auto flex flex-col"
            style={{ scrollbarGutter: 'stable' }}
          >
            {/* KPI cards */}
            {kpiSlot
              ? kpiSlot
              : Object.keys(kpiConfigs).length > 0 && (
                  <DetailPageKPIs activeTab={activeTab} configs={kpiConfigs} />
                )}

            {/* Tab content */}
            <Tabs
              value={activeTab}
              onValueChange={onTabChange}
              className="flex-1 min-h-0 flex flex-col"
            >
              {tabs.map((tab) => (
                <TabsContent
                  key={tab.id}
                  value={tab.id}
                  className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
                >
                  {tab.content}
                </TabsContent>
              ))}
            </Tabs>
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/DetailPageLayout.tsx
git commit -m "feat(detail-pages): add DetailPageLayout — L-frame shell with padding removal, sidebar, tabs"
```

---

## Task 6: Create barrel export

**Files:**
- Create: `src/components/detail-pages/index.ts`

- [ ] **Step 1: Create barrel file**

```typescript
// src/components/detail-pages/index.ts
export { DetailPageLayout, type DetailPageTab } from './DetailPageLayout';
export { DetailPageHeader, type DetailPageHeaderProps, type StatusOption, type HeaderAction } from './DetailPageHeader';
export {
  DetailPageSidebar,
  DetailPageDesktopSidebar,
  DetailPageMobileNav,
  type DetailPageSidebarProps,
  type SidebarSection,
  type SidebarItem,
} from './DetailPageSidebar';
export { DetailPageKPIs, kpiColors, type KPICardConfig } from './DetailPageKPIs';
export { useDetailPageTabs } from './useDetailPageTabs';
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/detail-pages/index.ts
git commit -m "feat(detail-pages): add barrel export"
```

---

## Task 7: Refactor CustomerDetailsPage to use shared components

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

This is the critical verification step. Customer MUST remain pixel-perfect after refactoring.

**What gets removed from CustomerDetailsPage:**
1. The padding removal `useEffect` (lines 186-217) → now in `DetailPageLayout`
2. The sidebar collapse state + `toggleSection` + `NAV_STORAGE_KEY` (lines 228-244) → now in `DetailPageDesktopSidebar`
3. The `mobileNavOpen` state (line 152) → now in `DetailPageMobileNav`
4. The hash-based tab logic (lines 127-150) → now in `useDetailPageTabs`
5. The entire header JSX (lines 532-673) → now in `DetailPageHeader`
6. The entire desktop sidebar JSX (lines 678-738) → now in `DetailPageDesktopSidebar`
7. The entire mobile Sheet JSX (lines 743-826) → now in `DetailPageMobileNav`
8. The outer `<div className="flex-1 flex flex-col">` wrapper → now in `DetailPageLayout`

**What stays in CustomerDetailsPage:**
- All data hooks (useCustomers, useCustomerNotes, useContracts, etc.)
- All KPI calculations (daysSinceContact, openTasks, totalUnpaid, etc.)
- All handler functions (handleEdit, handleDelete, handleTaskFormSubmit, etc.)
- All dialogs (ReserveCarDialog, AlertDialog, TaskFormDialog, TestDriveAddDialog)
- `SIDEBAR_SECTIONS` constant (computed from live data — badge counts)
- `CustomerDetailKPIs` component (too complex for config-driven KPIs)
- All tab content (Info tab, SalesTab, DocumentsTab, etc.)
- The `isEditing`/edit mode logic (Customer-specific URL-based edit mode)
- The `detailsExpanded` card collapse toggle (Customer-specific)

- [ ] **Step 1: Update imports**

At top of `src/pages/customers/CustomerDetailsPage.tsx`, add:

```typescript
import {
  DetailPageLayout,
  DetailPageHeader,
  useDetailPageTabs,
  type StatusOption,
  type HeaderAction,
} from '@/components/detail-pages';
```

Remove these imports that are no longer needed (now handled by shared components):

```typescript
// REMOVE these — no longer directly used:
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList } from '@/components/ui/tabs';
import { ErrorCard } from '@/components/ui/error-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
// REMOVE these icons (now in DetailPageHeader):
// ArrowLeft, MoreVertical, Zap (keep the rest)
```

Keep: `useEffect, useRef, useState` (still needed for edit mode, details toggle, etc.). Keep all icons used in SIDEBAR_SECTIONS and header extra controls.

- [ ] **Step 2: Replace tab logic**

Replace lines 127-150 (the `validTabs`, `hashTab`, `activeTab`, `changeTab`, and the `useEffect` for hash initialization) with:

```typescript
  const VALID_TABS = [
    'info', 'sales', 'contracts', 'testdrives', 'reserved',
    'notes', 'communication', 'facturi', 'tasks', 'activity',
  ];
  const { activeTab, changeTab } = useDetailPageTabs({ validTabs: VALID_TABS });
```

Also remove `const isDesktop = useMediaQuery(...)` and `const resolvedHash = hashTab;` (lines 140-141) — no longer needed.

- [ ] **Step 3: Remove padding removal useEffect**

Delete lines 186-217 (the `mainStyleRef` + `useEffect` that removes `<main>` padding). This is now handled by `DetailPageLayout`.

- [ ] **Step 4: Remove sidebar collapse state**

Delete lines 228-244 (the `NAV_STORAGE_KEY`, `collapsedSections` state, and `toggleSection` function). This is now handled by `DetailPageDesktopSidebar` internally.

Also delete line 152: `const [mobileNavOpen, setMobileNavOpen] = useState(false);` — now internal to `DetailPageMobileNav`.

- [ ] **Step 5: Extract status options constant**

After the `statusTriggerColors` map (line ~439), add:

```typescript
  const CUSTOMER_STATUS_OPTIONS: StatusOption[] = CUSTOMER_STATUSES.map((s) => ({
    value: s.value,
    label: s.label,
    triggerClass: statusTriggerColors[s.color] ?? '',
  }));
```

- [ ] **Step 6: Extract header extra controls and secondary actions**

Before the return statement, add:

```typescript
  const customerExtraControls = (
    <>
      {customer.phone && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`tel:${customer.phone.replace(/[^0-9+\-]/g, '')}`} aria-label="Sună clientul">
            <Phone className="h-4 w-4" />
          </a>
        </Button>
      )}
      {customer.email && (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <a href={`mailto:${encodeURIComponent(customer.email)}`} aria-label="Trimite email">
            <Mail className="h-4 w-4" />
          </a>
        </Button>
      )}
    </>
  );

  const customerSecondaryActions: HeaderAction[] = [
    {
      label: 'Rezervă mașină',
      icon: Car,
      onClick: () => { setReserveSearch(''); setSelectedReserveCarId(null); setIsReserveDialogOpen(true); },
      disabled: reservedCars.length > 0,
    },
    {
      label: 'Adaugă Task',
      icon: ClipboardList,
      onClick: () => { setEditingTask(null); setIsTaskFormOpen(true); },
    },
    {
      label: 'Programează Test Drive',
      icon: Key,
      onClick: () => setIsAddTestDriveOpen(true),
    },
    {
      label: 'Generare Document',
      icon: FileText,
      onClick: () => navigate(`/documente/generator?customerId=${id}`),
    },
    {
      label: 'Șterge client',
      icon: Trash2,
      onClick: () => setShowDeleteDialog(true),
      destructive: true,
    },
  ];

  const handleStatusChange = async (value: string) => {
    try {
      await updateCustomer({ id: customer.id, lead_status: value });
    } catch {
      toast.error('Eroare la actualizarea statusului');
    }
  };
```

- [ ] **Step 7: Replace the return statement**

Replace everything from `return (` (line ~529) through the closing `);` of the component (before `export default`) with:

```tsx
  return (
    <>
      <DetailPageLayout
        isLoading={isLoading}
        entityExists={!!customer}
        notFoundRedirect="/customers"
        notFoundMessage="Clientul nu a fost găsit."
        header={
          <DetailPageHeader
            backTo="/customers"
            backLabel="Înapoi la clienți"
            identity={
              <>
                <CustomerTypeBadge type={customer!.customer_type} className="h-6 text-xs shrink-0" />
                <h1 className="text-xl font-bold truncate">{getDisplayName()}</h1>
              </>
            }
            status={customer!.lead_status ?? 'nou'}
            statusOptions={CUSTOMER_STATUS_OPTIONS}
            onStatusChange={handleStatusChange}
            isStatusDisabled={isUpdating}
            primaryAction={{
              label: 'Editează',
              icon: Pencil,
              onClick: () => navigate(`/customers/${id}/edit`),
            }}
            secondaryActions={customerSecondaryActions}
            extraControls={customerExtraControls}
          />
        }
        sidebarSections={SIDEBAR_SECTIONS}
        sidebarStorageKey="customer-nav-collapsed"
        activeTab={activeTab}
        onTabChange={changeTab}
        kpiConfigs={{}}
        kpiSlot={
          <CustomerDetailKPIs
            activeTab={activeTab}
            daysSinceContact={daysSinceContact}
            openTasksCount={openTasks.length}
            activeDealsCount={activeDeals.length}
            totalUnpaid={totalUnpaid}
            pipelineValue={activeDeals.reduce((sum, s) => sum + (s.sale_price || 0), 0)}
            wonDealsCount={wonDeals.length}
            conversionRate={kpiConversionRate}
            totalInvoiced={customerInvoices.reduce((sum, inv) => sum + (inv.total_with_vat || 0), 0)}
            totalPaid={customerInvoices.filter((i) => i.anaf_status === 'accepted').reduce((sum, inv) => sum + (inv.total_with_vat || 0), 0)}
            totalOutstanding={totalUnpaid}
            anafPending={customerInvoices.filter((i) => ['draft', 'xml_generated', 'sent'].includes(i.anaf_status || '')).length}
            changeTab={changeTab}
            scheduledTdCount={allTestDrives.filter((td) => td.status === 'scheduled' || td.status === 'in_progress').length}
            completedTdCount={completedTds.length}
            interestRate={tdInterestRate}
            cancelledTdCount={allTestDrives.filter((td) => td.status === 'cancelled' || td.status === 'no_show').length}
            activeResCount={allReservations.length}
            expiringTodayCount={allReservations.filter((r) => r.reservation_type === 'temporary' && r.expires_at && new Date(r.expires_at).getTime() - Date.now() < 86400000).length}
            depositResCount={allReservations.filter((r) => r.reservation_type === 'deposit').length}
            totalDepositValue={allReservations.reduce((sum, r) => sum + (r.deposit_amount || 0), 0)}
          />
        }
        tabs={[
          {
            id: 'info',
            content: (
              <>
                <div className="mb-5">
                  <ContractReadinessBadge customer={customer!} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-3 items-start">
                  {/* LEFT — Date Client + Notă Rapidă */}
                  <div className="space-y-5">
                    {/* ... existing Date Client card + CustomerQuickNote — keep as-is */}
                  </div>
                  {/* RIGHT — Status & GDPR + Context Vânzare */}
                  <div className="space-y-5">
                    {/* ... existing status/GDPR card + DealContextBlock — keep as-is */}
                  </div>
                </div>
              </>
            ),
          },
          { id: 'sales', content: <SalesTab customerId={id!} enabled={activeTab === 'sales'} /> },
          { id: 'contracts', content: <DocumentsTab customerId={customer!.id} enabled={activeTab === 'contracts'} /> },
          { id: 'testdrives', content: <TestDriveTab customerId={customer!.id} enabled={activeTab === 'testdrives'} /> },
          { id: 'notes', content: <NotesTab customerId={id || ''} enabled={activeTab === 'notes'} /> },
          { id: 'communication', content: id ? <CustomerCommunicationTab customerId={id} /> : null },
          { id: 'facturi', content: <InvoicesTab customerId={customer!.id} enabled={activeTab === 'facturi'} /> },
          {
            id: 'reserved',
            content: (
              <ReservationsTab
                customerId={customer!.id}
                enabled={activeTab === 'reserved'}
                onReserve={() => setIsReserveDialogOpen(true)}
              />
            ),
          },
          { id: 'tasks', content: <TasksTab customerId={id!} enabled={activeTab === 'tasks'} /> },
          { id: 'activity', content: <ActivityTab customerId={id!} enabled={activeTab === 'activity'} /> },
        ]}
      />

      {/* Dialogs — outside DetailPageLayout, same as before */}
      <ReserveCarDialog
        open={isReserveDialogOpen}
        onOpenChange={setIsReserveDialogOpen}
        customer={customer}
        mode="reserve"
      />
      <AlertDialog open={!!confirmDialog} onOpenChange={(open) => { if (!open) setConfirmDialog(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare</AlertDialogTitle>
            <AlertDialogDescription>{confirmDialog?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirmDialog(null)}>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={() => { confirmDialog?.onConfirm(); setConfirmDialog(null); }}>
              Confirmă
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmare ștergere</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur doriți să ștergeți clientul <strong>{getDisplayName()}</strong>? Această acțiune nu poate fi anulată.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
            >
              {isDeleting ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <TaskFormDialog
        open={isTaskFormOpen}
        onOpenChange={(open) => { setIsTaskFormOpen(open); if (!open) setEditingTask(null); }}
        task={editingTask}
        onSubmit={handleTaskFormSubmit}
        isSubmitting={addTask.isPending || updateTask.isPending}
        fixedCustomerId={id}
      />
      <TestDriveAddDialog
        open={isAddTestDriveOpen}
        onOpenChange={setIsAddTestDriveOpen}
        customerId={id || ''}
      />
    </>
  );
```

**Note on Info tab content:** The `{/* ... existing Date Client card ... */}` comments above are placeholders in the PLAN only. When implementing, the subagent must copy the entire Info tab JSX (lines 893-1293 from original file) verbatim into the `content` of the first tab. Do NOT omit it. The Info tab contains: `ContractReadinessBadge`, the 2-column grid with Date Client card (FieldGrid sections), CustomerQuickNote, Status & GDPR card, and DealContextBlock.

- [ ] **Step 8: Remove old loading/404 guards**

Delete the early returns at lines 416-428:

```typescript
// DELETE these — now handled by DetailPageLayout:
  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!customer) {
    return <ErrorCard message="Clientul nu a fost găsit." onRetry={() => navigate('/customers')} />;
  }
```

**Important:** Since `DetailPageLayout` handles `isLoading` and `!entityExists`, the `customer` variable inside the component body is guaranteed non-null after the layout renders. Use `customer!` (non-null assertion) or restructure with an early check that returns the layout with `entityExists={false}`.

- [ ] **Step 9: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 10: Verify in browser**

Open `http://localhost:8080/customers/:id` and verify:
1. Header: back arrow, type badge, name, status dropdown, actions dropdown, edit button — all present and functional
2. Sidebar: desktop collapsible sections with localStorage persistence, mobile Sheet drawer
3. Tabs: hash-based navigation works (`#info`, `#sales`, `#notes`, etc.)
4. KPI cards: switch based on active tab
5. All tab content renders correctly (especially Info tab with all its subsections)
6. Loading skeleton shows on first load
7. 404 redirects to /customers for invalid IDs
8. Phone/email buttons work in header
9. All dialogs open/close correctly (Reserve, Delete, Task, Test Drive)
10. No console errors

- [ ] **Step 11: Commit**

```bash
git add src/components/detail-pages/ src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor(customers): use shared DetailPage components — pixel-perfect, zero regressions"
```

---

## Task 8: Update CarDetailPage to use shared sidebar (optional, validates reusability)

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx`
- Potentially remove: `src/components/cars/detail/CarDetailSidebar.tsx` (after migration)

This task validates that the shared components work for a second module. If time is tight, skip — it's not blocking Phase 2.

- [ ] **Step 1: Replace CarDetailSidebar imports with shared components**

In `CarDetailPage.tsx`, replace:
```typescript
import { CarDetailDesktopSidebar, CarDetailMobileNav } from './detail/CarDetailSidebar';
```
With:
```typescript
import { DetailPageDesktopSidebar, DetailPageMobileNav } from '@/components/detail-pages';
```

Update all references from `CarDetailDesktopSidebar` → `DetailPageDesktopSidebar` and `CarDetailMobileNav` → `DetailPageMobileNav`. Add `storageKey="car-nav-collapsed"` prop to `DetailPageDesktopSidebar`.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Verify in browser**

Open `http://localhost:8080/cars/:id` and verify sidebar works identically.

- [ ] **Step 4: Commit**

```bash
git add src/components/cars/CarDetailPage.tsx
git commit -m "refactor(cars): use shared DetailPageSidebar — validates reusability"
```

---

## Acceptance Criteria (Phase 1 complete when ALL pass)

- [ ] `src/components/detail-pages/` exists with 5 files + barrel
- [ ] `npx tsc --noEmit` → zero errors
- [ ] CustomerDetailsPage uses `DetailPageLayout`, `DetailPageHeader`, `useDetailPageTabs`
- [ ] Customer detail page: pixel-perfect match with before (all tabs, sidebar, KPIs, header)
- [ ] Mobile Sheet sidebar works on Customer
- [ ] Hash-based tab navigation works (`#info`, `#sales`, `#notes`, etc.)
- [ ] KPI cards switch on tab change
- [ ] Loading skeleton renders
- [ ] 404 state renders with error card
- [ ] No console errors in browser
- [ ] Sidebar collapse state persists in localStorage
