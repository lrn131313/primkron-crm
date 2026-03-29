# Activity Tab Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the inline activity tab in CustomerDetailsPage with a standalone ActivityTab component matching the design system, with realtime updates, entity icons, clickable navigation, temporal grouping, and filter pills.

**Architecture:** Create `ActivityTab.tsx` as a separate component (like TasksTab). Enhance `useCustomerActivityLog` hook with realtime subscription and `enabled` param. Replace inline code in `CustomerDetailsPage`. Add `logActivity` calls to reservation mutations.

**Tech Stack:** React 18, Supabase Realtime (postgres_changes), TanStack Query, date-fns, Lucide icons, shadcn/ui Button

---

### Task 1: Enhance useCustomerActivityLog hook

**Files:**
- Modify: `src/hooks/useCustomerActivityLog.ts`

- [ ] **Step 1: Update hook to accept `enabled` param and return loading/error**

```tsx
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface ActivityLogEntry {
  id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
  metadata: Record<string, unknown> | null;
}

export function useCustomerActivityLog(
  customerId: string | null | undefined,
  enabled = true
) {
  const queryClient = useQueryClient();

  // Realtime subscription — auto-refresh on new activity
  useEffect(() => {
    if (!customerId || !enabled) return;
    const channel = supabase
      .channel(`activity-log-${customerId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'activity_log',
          filter: `customer_id=eq.${customerId}`,
        },
        () => {
          queryClient.invalidateQueries({
            queryKey: queryKeys.customerActivityLog(customerId),
          });
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [customerId, enabled, queryClient]);

  return useQuery({
    queryKey: queryKeys.customerActivityLog(customerId),
    queryFn: async () => {
      if (!customerId) return [];

      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data || []) as ActivityLogEntry[];
    },
    enabled: !!customerId && enabled,
  });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useCustomerActivityLog.ts
git commit -m "feat: add realtime + enabled param to useCustomerActivityLog"
```

---

### Task 2: Create ActivityTab component

**Files:**
- Create: `src/components/customers/ActivityTab.tsx`

- [ ] **Step 1: Create the full ActivityTab component**

```tsx
import { startOfDay, subDays, differenceInDays } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Activity,
  AlertCircle,
  CalendarCheck,
  Car,
  ChevronRight,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileText,
  GitBranch,
  Loader2,
  MessageSquare,
  Route,
  StickyNote,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  useCustomerActivityLog,
  type ActivityLogEntry,
} from '@/hooks/useCustomerActivityLog';
import { safeFormatDate } from '@/lib/utils';

// --- Types ---

interface ActivityTabProps {
  customerId: string;
  enabled: boolean;
}

interface EntityConfig {
  icon: LucideIcon;
  bg: string;
  label: string;
  route?: (id: string) => string;
}

interface FilterDef {
  value: string;
  label: string;
  match: (entityType: string) => boolean;
}

// --- Constants ---

const ENTITY_CONFIG: Record<string, EntityConfig> = {
  tasks: { icon: ClipboardList, bg: 'bg-amber-500', label: 'Sarcini', route: (id) => `/tasks/${id}` },
  notes: { icon: StickyNote, bg: 'bg-purple-500', label: 'Note', route: undefined },
  contracts: { icon: FileText, bg: 'bg-primary', label: 'Contracte', route: (id) => `/documente/${id}` },
  cars: { icon: Car, bg: 'bg-blue-500', label: 'Mașini', route: (id) => `/cars/${id}` },
  customers: { icon: Users, bg: 'bg-emerald-500', label: 'Clienți', route: (id) => `/customers/${id}` },
  customer: { icon: Users, bg: 'bg-emerald-500', label: 'Clienți', route: (id) => `/customers/${id}` },
  test_drive: { icon: Route, bg: 'bg-orange-500', label: 'Test Drive', route: (id) => `/test-drives/${id}` },
  test_drives: { icon: Route, bg: 'bg-orange-500', label: 'Test Drive', route: (id) => `/test-drives/${id}` },
  communication: { icon: MessageSquare, bg: 'bg-sky-500', label: 'Comunicare', route: undefined },
  service_orders: { icon: Wrench, bg: 'bg-green-500', label: 'Service', route: (id) => `/service/${id}` },
  sale: { icon: DollarSign, bg: 'bg-teal-500', label: 'Vânzări', route: (id) => `/sales/${id}` },
  sale_payments: { icon: CreditCard, bg: 'bg-teal-500', label: 'Plăți', route: (id) => `/sales/${id}` },
  sales_pipeline: { icon: GitBranch, bg: 'bg-indigo-500', label: 'Pipeline', route: (id) => `/pipeline/deals/${id}` },
  reservations: { icon: CalendarCheck, bg: 'bg-pink-500', label: 'Rezervări', route: undefined },
};

const DEFAULT_CONFIG: EntityConfig = { icon: Activity, bg: 'bg-muted-foreground', label: 'Altele', route: undefined };

const ENTITY_FILTERS: FilterDef[] = [
  { value: 'all', label: 'Toate', match: () => true },
  { value: 'tasks', label: 'Sarcini', match: (t) => t === 'tasks' },
  { value: 'notes', label: 'Note', match: (t) => t === 'notes' },
  { value: 'contracts', label: 'Contracte', match: (t) => t === 'contracts' },
  { value: 'cars', label: 'Mașini', match: (t) => t === 'cars' },
  { value: 'td', label: 'Test Drive', match: (t) => t.startsWith('test_drive') },
  { value: 'comm', label: 'Comunicare', match: (t) => t === 'communication' },
  { value: 'service', label: 'Service', match: (t) => t === 'service_orders' },
  { value: 'sales', label: 'Vânzări', match: (t) => ['sale', 'sale_payments', 'sales_pipeline'].includes(t) },
  { value: 'reserv', label: 'Rezervări', match: (t) => t === 'reservations' },
];

// --- Helpers ---

function getEntityConfig(entityType: string | null): EntityConfig {
  if (!entityType) return DEFAULT_CONFIG;
  return ENTITY_CONFIG[entityType] || DEFAULT_CONFIG;
}

function groupByDay(entries: ActivityLogEntry[]) {
  const now = new Date();
  const today = startOfDay(now);
  const yesterday = subDays(today, 1);
  const weekAgo = subDays(today, 7);

  const groups: { today: ActivityLogEntry[]; yesterday: ActivityLogEntry[]; thisWeek: ActivityLogEntry[]; older: ActivityLogEntry[] } = {
    today: [],
    yesterday: [],
    thisWeek: [],
    older: [],
  };

  for (const entry of entries) {
    const d = new Date(entry.created_at || '');
    if (Number.isNaN(d.getTime())) continue;
    if (d >= today) groups.today.push(entry);
    else if (d >= yesterday) groups.yesterday.push(entry);
    else if (d >= weekAgo) groups.thisWeek.push(entry);
    else groups.older.push(entry);
  }

  return [
    { label: 'Astăzi', entries: groups.today },
    { label: 'Ieri', entries: groups.yesterday },
    { label: 'Ultimele 7 zile', entries: groups.thisWeek },
    { label: 'Mai vechi', entries: groups.older },
  ].filter((g) => g.entries.length > 0);
}

// --- Sub-components ---

function ActivityEntry({ entry }: { entry: ActivityLogEntry }) {
  const navigate = useNavigate();
  const config = getEntityConfig(entry.entity_type);
  const Icon = config.icon;
  const hasLink = !!(entry.entity_id && config.route);
  const entityRoute = hasLink ? config.route!(entry.entity_id!) : '';

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: accessible via role+tabIndex+onKeyDown
    <div
      className={`flex items-start gap-3 rounded-md p-2.5 -mx-2.5 transition-colors ${
        hasLink ? 'cursor-pointer hover:bg-muted/50' : ''
      }`}
      role={hasLink ? 'button' : undefined}
      tabIndex={hasLink ? 0 : undefined}
      onClick={() => hasLink && navigate(entityRoute)}
      onKeyDown={(e) => {
        if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          navigate(entityRoute);
        }
      }}
    >
      <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${config.bg}`}>
        <Icon className="h-3.5 w-3.5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm">{entry.description || 'Activitate'}</p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {entry.user_name && <span className="font-medium">{entry.user_name}</span>}
          {entry.user_name && ' · '}
          {safeFormatDate(entry.created_at, 'd MMM yyyy, HH:mm')}
        </p>
      </div>
      {hasLink && <ChevronRight className="h-4 w-4 text-muted-foreground/40 mt-1 shrink-0" />}
    </div>
  );
}

// --- Main Component ---

export function ActivityTab({ customerId, enabled }: ActivityTabProps) {
  const { data: activityLog = [], isLoading, error } = useCustomerActivityLog(customerId, enabled);
  const [filter, setFilter] = useState('all');

  const activeFilter = ENTITY_FILTERS.find((f) => f.value === filter) || ENTITY_FILTERS[0];

  const filtered = useMemo(
    () => activityLog.filter((e) => activeFilter.match(e.entity_type || '')),
    [activityLog, activeFilter]
  );

  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  // Count per filter (for pill badges)
  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of ENTITY_FILTERS) {
      counts[f.value] = f.value === 'all'
        ? activityLog.length
        : activityLog.filter((e) => f.match(e.entity_type || '')).length;
    }
    return counts;
  }, [activityLog]);

  // Inactivity warning
  const daysSinceLastActivity = useMemo(() => {
    if (activityLog.length === 0) return null;
    const latest = new Date(activityLog[0].created_at || '');
    if (Number.isNaN(latest.getTime())) return null;
    const diff = differenceInDays(new Date(), latest);
    return diff >= 7 ? diff : null;
  }, [activityLog]);

  if (!enabled) return null;

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 gap-3">
        <h3 className="text-sm font-semibold flex items-center gap-2 shrink-0">
          <Activity className="h-4 w-4 text-primary" />
          Activitate
          {activityLog.length > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {activityLog.length}
            </span>
          )}
        </h3>
        <div className="flex flex-wrap gap-1 justify-end">
          {ENTITY_FILTERS.map((f) => {
            const count = filterCounts[f.value] || 0;
            if (f.value !== 'all' && count === 0) return null;
            return (
              <Button
                key={f.value}
                variant={filter === f.value ? 'default' : 'outline'}
                size="xs"
                onClick={() => setFilter(f.value)}
                className="text-[11px] h-6 px-2"
              >
                {f.label}
                {f.value !== 'all' && count > 0 && ` (${count})`}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Inactivity warning */}
      {daysSinceLastActivity && !isLoading && (
        <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 mb-4 text-xs text-amber-800 dark:text-amber-300">
          Fără activitate de {daysSinceLastActivity} zile
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Eroare la încărcarea activității.</p>
        </div>
      ) : activityLog.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Activity className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <p className="text-sm text-muted-foreground">
            Nicio activitate de tip „{activeFilter.label}" în ultimele 50 de înregistrări.
          </p>
          <Button variant="link" size="sm" onClick={() => setFilter('all')} className="mt-1">
            Arată toate
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="flex items-center gap-2 mb-2">
                <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  {group.label}
                </h4>
                <div className="flex-1 border-t border-border/40" />
              </div>
              <div className="space-y-0.5">
                {group.entries.map((entry) => (
                  <ActivityEntry key={entry.id} entry={entry} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Commit**

```bash
git add src/components/customers/ActivityTab.tsx
git commit -m "feat: create ActivityTab component with icons, filters, grouping, realtime"
```

---

### Task 3: Replace inline activity code in CustomerDetailsPage

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Add ActivityTab import, remove old imports**

Add at the top imports:
```tsx
import { ActivityTab } from '@/components/customers/ActivityTab';
```

Remove these imports (if no longer used elsewhere in the file):
- `History` from lucide-react (check if used elsewhere first)
- `Card`, `CardContent`, `CardHeader`, `CardTitle` from ui/card (check if used elsewhere first)
- `useCustomerActivityLog` (check if used elsewhere — it's at line 333)

- [ ] **Step 2: Remove the hook call**

Replace line 333:
```tsx
const { data: activityLog = [] } = useCustomerActivityLog(id);
```
With nothing (delete the line).

- [ ] **Step 3: Replace inline TabsContent with ActivityTab**

Replace the entire activity TabsContent block (lines ~1340-1394) with:
```tsx
{/* Activity Tab */}
<TabsContent
  value="activity"
  className="flex-1 min-h-0 data-[state=inactive]:hidden px-4 pb-4 mt-0"
>
  <ActivityTab customerId={id!} enabled={activeTab === 'activity'} />
</TabsContent>
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 5: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "refactor: replace inline activity tab with ActivityTab component"
```

---

### Task 4: Add activity logging to reservation mutations

**Files:**
- Modify: `src/hooks/useCarReservations.ts`

- [ ] **Step 1: Import logActivity and useAuth**

Add imports at top of file:
```tsx
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from '@/hooks/useAuth';
```

- [ ] **Step 2: Add auth context to useCarReservationMutations**

The `logActivity` function requires `dealershipId`, `userId`, `userName` explicitly (it does NOT read from auth context automatically). Add `useAuth` inside the hook:

```tsx
export function useCarReservationMutations() {
  const queryClient = useQueryClient();
  const { profile, dealershipId } = useAuth();
  // ... rest of hook
```

- [ ] **Step 3: Add logActivity to reserveCarRpc onSuccess**

In `reserveCarRpc` mutation's `onSuccess` callback (after existing invalidations, around line 146), add:

```tsx
onSuccess: (_data, variables) => {
  // existing invalidations stay...
  queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
  queryClient.invalidateQueries({ queryKey: ['car-reservations-by-car'] });
  queryClient.invalidateQueries({ queryKey: ['car-activity-log'] });
  queryClient.invalidateQueries({ queryKey: queryKeys.cars });
  queryClient.invalidateQueries({ queryKey: ['car'] });

  // Log activity for customer timeline
  if (variables.p_customer_id && dealershipId && profile?.id) {
    logActivity({
      dealershipId,
      userId: profile.id,
      userName: profile.full_name || 'Utilizator',
      actionType: 'reservation_created',
      entityType: 'reservations',
      description: `Rezervare ${variables.p_reservation_type === 'deposit' ? 'cu avans' : 'temporară'} creată`,
      customerId: variables.p_customer_id,
      carId: variables.p_car_id,
    });
  }
},
```

- [ ] **Step 4: Add logActivity to unreserveCarRpc onSuccess**

In `unreserveCarRpc` mutation's `onSuccess` callback (around line 170), the mutation doesn't have `customer_id` available. Skip logging for now (car status change is already logged by the cars DB trigger). Add a comment:
```tsx
// TODO: log reservation release when customer_id is available in unreserve flow
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 5: Commit**

```bash
git add src/hooks/useCarReservations.ts
git commit -m "feat: add activity logging for car reservations"
```

---

### Task 5: Verify in browser + Biome format

**Files:**
- All modified files

- [ ] **Step 1: Biome format**

Run: `npx @biomejs/biome format --write src/components/customers/ActivityTab.tsx src/hooks/useCustomerActivityLog.ts src/hooks/useCarReservations.ts src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 2: Verify TypeScript after formatting**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 3: Verify in browser**

Open `http://localhost:8080`, navigate to a customer detail page, click on the "Activitate" tab. Check:
1. Loading spinner appears briefly
2. Activity entries show with icons (not colored dots)
3. Temporal grouping works (Astăzi, Ieri, etc.)
4. Filter pills appear and work — clicking filters the list
5. Clicking a task/test-drive/car entry navigates to the detail page
6. Inactivity warning shows if last activity > 7 days ago
7. Empty state shows correctly for customers with no activity
8. Filter-specific empty state works

- [ ] **Step 4: Check browser console for errors**

Open DevTools → Console. Expected: 0 errors related to ActivityTab.

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "chore: biome format + activity tab verified in browser"
```
