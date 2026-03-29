# Activity Tab Redesign — Design Spec

**Date:** 2026-03-29
**Scope:** Phase 1 — MUST FIX + SHOULD FIX (points 1-9 from review)

## Problem

The Activity tab in CustomerDetailsPage is inline code (not a separate component) using the old Card/CardHeader pattern. It lacks loading states, error handling, realtime updates, entity navigation, icons, and filtering. All other customer detail tabs follow a consistent `rounded-xl border gradient` pattern with proper states.

## Architecture

### New Component: `ActivityTab.tsx`

Extract from `CustomerDetailsPage.tsx` into `src/components/customers/ActivityTab.tsx`.

**Props:**
```tsx
interface ActivityTabProps {
  customerId: string;
  enabled: boolean; // lazy load — only fetch when tab is active
}
```

**Pattern:** Identical to TasksTab.tsx — separate component, `enabled` prop, `useNavigate` for entity clicks.

### Hook Changes: `useCustomerActivityLog.ts`

**Current:** Returns only `data`, no loading/error. No realtime. Hard limit 50.

**Changes:**
1. Return `isLoading` and `error` from useQuery
2. Add Supabase realtime channel (pattern from `useNotifications.ts`) — listen for INSERT on `activity_log` where `customer_id=eq.${customerId}`, invalidate query on event
3. Accept `enabled` param (passed from ActivityTab's `enabled` prop)
4. Keep limit at 50 for now (Phase 2 = pagination)

```tsx
export function useCustomerActivityLog(
  customerId: string | null | undefined,
  enabled = true
) {
  const queryClient = useQueryClient();

  // Realtime subscription
  useEffect(() => {
    if (!customerId || !enabled) return;
    const channel = supabase
      .channel(`activity-log-${customerId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'activity_log',
        filter: `customer_id=eq.${customerId}`,
      }, () => {
        // Debounce: multiple rapid INSERTs won't cause multiple refetches
        // React Query already deduplicates concurrent invalidations
        queryClient.invalidateQueries({
          queryKey: queryKeys.customerActivityLog(customerId)
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [customerId, enabled, queryClient]);

  return useQuery({
    queryKey: queryKeys.customerActivityLog(customerId),
    queryFn: async () => { /* existing logic */ },
    enabled: !!customerId && enabled,
  });
}
```

## UI Design

### Outer Wrapper (matches all other tabs)

```tsx
<div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
```

No `max-h-[60vh]`. No nested scroll containers.

### Header

```tsx
<div className="flex items-center justify-between mb-4">
  <h3 className="text-sm font-semibold flex items-center gap-2">
    <Activity className="h-4 w-4 text-primary" />
    Activitate
    {count > 0 && (
      <span className="min-w-[18px] h-[18px] ... rounded-full bg-primary text-primary-foreground text-[11px]">
        {count}
      </span>
    )}
  </h3>
  {/* Filter pills (right side, wraps on narrow screens) */}
  <div className="flex flex-wrap gap-1">
    {ENTITY_FILTERS.map(f => (
      <Button key={f.value} variant={active ? 'default' : 'outline'} size="xs">
        {f.label}
      </Button>
    ))}
  </div>
</div>
```

### Filter Pills

Filters are **group-based predicates**, not exact entity_type matches (because entity_types are inconsistent — `test_drive` vs `test_drives`, `customer` vs `customers`):

```tsx
const ENTITY_FILTERS = [
  { value: 'all',       label: 'Toate',      match: () => true },
  { value: 'tasks',     label: 'Sarcini',    match: (t: string) => t === 'tasks' },
  { value: 'notes',     label: 'Note',       match: (t: string) => t === 'notes' },
  { value: 'contracts', label: 'Contracte',  match: (t: string) => t === 'contracts' },
  { value: 'cars',      label: 'Mașini',     match: (t: string) => t === 'cars' },
  { value: 'td',        label: 'Test Drive', match: (t: string) => t.startsWith('test_drive') },
  { value: 'comm',      label: 'Comunicare', match: (t: string) => t === 'communication' },
  { value: 'service',   label: 'Service',    match: (t: string) => t === 'service_orders' },
  { value: 'sales',     label: 'Vânzări',    match: (t: string) => ['sale', 'sale_payments', 'sales_pipeline'].includes(t) },
  { value: 'reserv',   label: 'Rezervări',  match: (t: string) => t === 'reservations' },
];
```

Filter is client-side on the 50 fetched entries. State: `const [filter, setFilter] = useState('all')`.

**Container:** `flex flex-wrap gap-1` (wraps on narrow screens).

**Counts on pills:** Each pill shows count of matching entries: `Sarcini (3)`. Helps agent see at a glance what happened without clicking.

**Filter-specific empty state:** When filter is active and returns 0 results:
```tsx
<p>Nicio activitate de tip "{filterLabel}" în ultimele 50 de înregistrări.</p>
<Button variant="link" size="sm" onClick={() => setFilter('all')}>Arată toate</Button>
```

### Inactivity Warning

If the most recent activity entry is older than 7 days, show a subtle banner above the timeline:
```tsx
<div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 mb-4 text-xs text-amber-800 dark:text-amber-300">
  ⚠ Fără activitate de {daysSince} zile
</div>
```

### States

**Loading:**
```tsx
<div className="flex items-center justify-center py-8">
  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
</div>
```

**Error:**
```tsx
<div className="flex flex-col items-center justify-center py-12 text-center">
  <AlertCircle className="h-12 w-12 text-muted-foreground/40 mb-3" />
  <p className="text-sm text-muted-foreground">Eroare la încărcarea activității.</p>
</div>
```

**Empty:**
```tsx
<div className="flex flex-col items-center justify-center py-12 text-center">
  <Activity className="h-12 w-12 text-muted-foreground/40 mb-3" />
  <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
</div>
```

### Timeline Entries

Each entry is a clickable card (if entity_id exists) with icon instead of colored dot. Accessible: `role`, `tabIndex`, `onKeyDown` for keyboard navigation.

```tsx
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
  {/* Icon circle */}
  <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}>
    <EntityIcon className="h-3.5 w-3.5 text-white" />
  </div>

  {/* Content */}
  <div className="flex-1 min-w-0">
    <p className="text-sm">{entry.description || 'Activitate'}</p>
    <p className="text-xs text-muted-foreground mt-0.5">
      {entry.user_name && <span className="font-medium">{entry.user_name}</span>}
      {entry.user_name && ' · '}
      {safeFormatDate(entry.created_at, 'd MMM yyyy, HH:mm')}
    </p>
  </div>

  {/* Arrow indicator for clickable */}
  {hasLink && <ChevronRight className="h-4 w-4 text-muted-foreground/40 mt-1 shrink-0" />}
</div>
```

### Entity Config Map

Single source of truth for icons, colors, labels, and route mapping:

```tsx
const ENTITY_CONFIG: Record<string, {
  icon: LucideIcon;
  bg: string;
  label: string;
  route?: (id: string) => string;
}> = {
  tasks:           { icon: ClipboardList, bg: 'bg-amber-500',   label: 'Sarcini',    route: (id) => `/tasks/${id}` },
  notes:           { icon: StickyNote,    bg: 'bg-purple-500',  label: 'Note',        route: undefined }, // notes don't have individual pages
  contracts:       { icon: FileText,      bg: 'bg-primary',     label: 'Contracte',   route: (id) => `/documente/${id}` },
  cars:            { icon: Car,           bg: 'bg-blue-500',    label: 'Mașini',      route: (id) => `/cars/${id}` },
  customers:       { icon: Users,         bg: 'bg-emerald-500', label: 'Clienți',     route: (id) => `/customers/${id}` },
  customer:        { icon: Users,         bg: 'bg-emerald-500', label: 'Clienți',     route: (id) => `/customers/${id}` },
  test_drive:      { icon: Route,         bg: 'bg-orange-500',  label: 'Test Drive',  route: (id) => `/test-drives/${id}` },
  test_drives:     { icon: Route,         bg: 'bg-orange-500',  label: 'Test Drive',  route: (id) => `/test-drives/${id}` },
  communication:   { icon: MessageSquare, bg: 'bg-sky-500',     label: 'Comunicare',  route: undefined },
  service_orders:  { icon: Wrench,        bg: 'bg-green-500',   label: 'Service',     route: (id) => `/service/${id}` },
  sale:            { icon: DollarSign,    bg: 'bg-teal-500',    label: 'Vânzări',     route: (id) => `/sales/${id}` },
  sale_payments:   { icon: CreditCard,    bg: 'bg-teal-500',    label: 'Plăți',       route: (id) => `/sales/${id}` },
  sales_pipeline:  { icon: GitBranch,     bg: 'bg-indigo-500',  label: 'Pipeline',    route: (id) => `/pipeline/deals/${id}` },
  reservations:    { icon: CalendarCheck, bg: 'bg-pink-500',    label: 'Rezervări',  route: undefined }, // reservation detail doesn't exist as standalone page
};

// Fallback for unknown types
const DEFAULT_CONFIG = { icon: Activity, bg: 'bg-muted-foreground', label: 'Altele', route: undefined };
```

### Temporal Grouping

Group entries by day sections: Astăzi, Ieri, Ultimele 7 zile, Mai vechi.

```tsx
function groupByDay(entries: ActivityLogEntry[]): { label: string; entries: ActivityLogEntry[] }[] {
  const now = new Date();
  const today = startOfDay(now);
  const yesterday = subDays(today, 1);
  const weekAgo = subDays(today, 7);

  const groups = { today: [], yesterday: [], thisWeek: [], older: [] };

  for (const entry of entries) {
    const d = new Date(entry.created_at || '');
    if (isNaN(d.getTime())) continue; // skip invalid dates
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
  ].filter(g => g.entries.length > 0);
}
```

Section headers use the same pattern as TasksTab:
```tsx
<div className="flex items-center gap-2 mb-2">
  <h4 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{label}</h4>
  <div className="flex-1 border-t border-border/40" />
</div>
```

## Additional Changes

### Add activity logging to reservations

`useCarReservations` (or wherever reservation create/edit/release happens) must call `logActivity()` with `entityType: 'reservations'` for:
- Reservation created
- Reservation edited (extended, deposit changed)
- Reservation released/expired

### Verify realtime filter works

Check that `activity_log` table has appropriate `REPLICA IDENTITY` for the `customer_id` column filter to work in Supabase realtime. If using default (primary key only), the filter `customer_id=eq.${id}` will silently match ALL inserts. May need: `ALTER TABLE activity_log REPLICA IDENTITY FULL;`

## Changes Summary

| File | Action |
|------|--------|
| `src/components/customers/ActivityTab.tsx` | **CREATE** — new component |
| `src/hooks/useCustomerActivityLog.ts` | **EDIT** — add realtime, return isLoading/error, accept enabled |
| `src/pages/customers/CustomerDetailsPage.tsx` | **EDIT** — replace inline code with `<ActivityTab>`, remove activity-related imports/state |
| `src/hooks/useCarReservations.ts` (or similar) | **EDIT** — add `logActivity()` calls for reservations |

## What's NOT in Scope (Phase 2)

- Pagination / infinite scroll / "Încarcă mai multe"
- Security: migrare logActivity() la server-side RPC
- Deduplication of DB trigger vs frontend logActivity entries
- Entity type normalization (singular vs plural) in existing data
