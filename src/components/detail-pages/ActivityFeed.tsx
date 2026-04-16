import { startOfDay, subDays } from 'date-fns';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  AlertCircle,
  Calendar,
  Car,
  ChevronRight,
  ChevronsUpDown,
  ClipboardList,
  CreditCard,
  DollarSign,
  FileText,
  GitBranch,
  History,
  MessageSquare,
  Route,
  StickyNote,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, safeFormatDate } from '@/lib/utils';

// --- Types ---

export interface ActivityFeedEntry {
  id: string;
  action_type: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
  metadata?: Record<string, unknown> | null;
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

/** Action-based filter option — used when entries share entity_type but vary by action_type
 * (e.g., Task activity feed with completed/assigned/note_created/etc.) */
export interface ActionFilterOption {
  value: string;
  label: string;
  /** action_type values that match this filter */
  matches: string[];
}

interface ActivityFeedProps {
  entries: ActivityFeedEntry[];
  isLoading: boolean;
  error?: Error | null;
  hasMore?: boolean;
  onLoadMore?: () => void;
  /** Override entity config for action-based coloring (e.g., task, service) */
  actionConfig?: Record<string, { icon: LucideIcon; bg: string }>;
  /** Hide filter pills — useful when all entries are the same entity type */
  hideFilters?: boolean;
  /** When provided, renders a Popover multi-select filter over action_type (Customer pattern) */
  actionFilterOptions?: ActionFilterOption[];
}

// --- Constants ---

const ENTITY_CONFIG: Record<string, EntityConfig> = {
  tasks: {
    icon: ClipboardList,
    bg: 'bg-amber-500',
    label: 'Sarcini',
    route: (id) => `/sarcini/${id}`,
  },
  notes: { icon: StickyNote, bg: 'bg-purple-500', label: 'Note', route: undefined },
  contracts: {
    icon: FileText,
    bg: 'bg-primary',
    label: 'Contracte',
    route: (id) => `/documente/${id}`,
  },
  cars: { icon: Car, bg: 'bg-blue-500', label: 'Mașini', route: (id) => `/masini/${id}` },
  customers: {
    icon: Users,
    bg: 'bg-emerald-500',
    label: 'Clienți',
    route: (id) => `/clienti/${id}`,
  },
  customer: {
    icon: Users,
    bg: 'bg-emerald-500',
    label: 'Clienți',
    route: (id) => `/clienti/${id}`,
  },
  test_drive: {
    icon: Route,
    bg: 'bg-orange-500',
    label: 'Test Drive',
    route: (id) => `/test-drive/${id}`,
  },
  test_drives: {
    icon: Route,
    bg: 'bg-orange-500',
    label: 'Test Drive',
    route: (id) => `/test-drive/${id}`,
  },
  communication: { icon: MessageSquare, bg: 'bg-sky-500', label: 'Comunicare', route: undefined },
  service_orders: {
    icon: Wrench,
    bg: 'bg-green-500',
    label: 'Service',
    route: (id) => `/service/${id}`,
  },
  service_order: {
    icon: Wrench,
    bg: 'bg-green-500',
    label: 'Service',
    route: (id) => `/service/${id}`,
  },
  sale: { icon: DollarSign, bg: 'bg-teal-500', label: 'Vânzări', route: (id) => `/vanzari/${id}` },
  sale_payments: {
    icon: CreditCard,
    bg: 'bg-teal-500',
    label: 'Plăți',
    route: (id) => `/vanzari/${id}`,
  },
  sales_pipeline: {
    icon: GitBranch,
    bg: 'bg-indigo-500',
    label: 'Pipeline',
    route: (id) => `/pipeline/oportunitati/${id}`,
  },
};

const DEFAULT_CONFIG: EntityConfig = {
  icon: Activity,
  bg: 'bg-muted-foreground',
  label: 'Altele',
  route: undefined,
};

const ENTITY_FILTERS: FilterDef[] = [
  { value: 'all', label: 'Toate', match: () => true },
  { value: 'tasks', label: 'Sarcini', match: (t) => t === 'tasks' },
  { value: 'notes', label: 'Note', match: (t) => t === 'notes' },
  { value: 'contracts', label: 'Contracte', match: (t) => t === 'contracts' },
  { value: 'cars', label: 'Mașini', match: (t) => t === 'cars' },
  { value: 'td', label: 'Test Drive', match: (t) => t.startsWith('test_drive') },
  { value: 'comm', label: 'Comunicare', match: (t) => t === 'communication' },
  {
    value: 'service',
    label: 'Service',
    match: (t) => t === 'service_orders' || t === 'service_order',
  },
  {
    value: 'sales',
    label: 'Vânzări',
    match: (t) => ['sale', 'sale_payments', 'sales_pipeline'].includes(t),
  },
  { value: 'reserv', label: 'Rezervări', match: (t) => t === 'reservations' },
];

// --- Helpers ---

function getEntityConfig(entityType: string | null): EntityConfig {
  if (!entityType) return DEFAULT_CONFIG;
  return ENTITY_CONFIG[entityType] || DEFAULT_CONFIG;
}

function groupByDay(entries: ActivityFeedEntry[]) {
  const now = new Date();
  const today = startOfDay(now);
  const weekAgo = subDays(today, 7);
  const twoWeeksAgo = subDays(today, 14);
  const monthAgo = subDays(today, 30);

  const groups: {
    week: ActivityFeedEntry[];
    twoWeeks: ActivityFeedEntry[];
    month: ActivityFeedEntry[];
    older: ActivityFeedEntry[];
  } = { week: [], twoWeeks: [], month: [], older: [] };

  for (const entry of entries) {
    const d = new Date(entry.created_at || '');
    if (Number.isNaN(d.getTime())) continue;
    if (d >= weekAgo) groups.week.push(entry);
    else if (d >= twoWeeksAgo) groups.twoWeeks.push(entry);
    else if (d >= monthAgo) groups.month.push(entry);
    else groups.older.push(entry);
  }

  return [
    { label: 'Ultimele 7 zile', entries: groups.week },
    { label: 'Ultimele 14 zile', entries: groups.twoWeeks },
    { label: 'Ultimele 30 zile', entries: groups.month },
    { label: 'Mai vechi', entries: groups.older },
  ].filter((g) => g.entries.length > 0);
}

// --- Sub-components ---

function ActivityEntry({
  entry,
  actionConfig,
}: {
  entry: ActivityFeedEntry;
  actionConfig?: Record<string, { icon: LucideIcon; bg: string }>;
}) {
  const navigate = useNavigate();

  // Use actionConfig override if provided, otherwise fall back to entity-based config
  const actionOverride = actionConfig?.[entry.action_type];
  const entityCfg = getEntityConfig(entry.entity_type);
  const Icon = actionOverride?.icon || entityCfg.icon;
  const bg = actionOverride?.bg || entityCfg.bg;
  const hasLink = !!(entry.entity_id && entityCfg.route);
  const entityRoute = hasLink ? entityCfg.route!(entry.entity_id!) : '';

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: accessible via role+tabIndex+onKeyDown
    <div
      className={`flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-background transition-all ${
        hasLink ? 'cursor-pointer hover:border-border hover:shadow-sm' : ''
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
      <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${bg}`}>
        <Icon className="h-3.5 w-3.5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">
          {(entry.description || 'Activitate').replace(/\s*\(cancelled\)/gi, '')}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {safeFormatDate(entry.created_at, 'd MMM yyyy, HH:mm')}
          </span>
          {entry.user_name && (
            <>
              <span className="text-muted-foreground/40">&bull;</span>
              <span className="font-medium text-primary">{entry.user_name}</span>
            </>
          )}
        </div>
      </div>
      {hasLink && <ChevronRight className="h-4 w-4 text-muted-foreground/40 mt-1 shrink-0" />}
    </div>
  );
}

// --- Main Component ---

export function ActivityFeed({
  entries,
  isLoading,
  error,
  hasMore,
  onLoadMore,
  actionConfig,
  hideFilters,
  actionFilterOptions,
}: ActivityFeedProps) {
  const [filter, setFilter] = useState('all');
  const [selectedActions, setSelectedActions] = useState<string[]>([]);
  const [actionFilterOpen, setActionFilterOpen] = useState(false);

  const activeFilter = ENTITY_FILTERS.find((f) => f.value === filter) || ENTITY_FILTERS[0];

  // Action-based filtering (when actionFilterOptions is provided)
  const activeActionTypes = useMemo(() => {
    if (!actionFilterOptions || selectedActions.length === 0) return null;
    const types = new Set<string>();
    for (const key of selectedActions) {
      const opt = actionFilterOptions.find((o) => o.value === key);
      if (opt) for (const t of opt.matches) types.add(t);
    }
    return types;
  }, [actionFilterOptions, selectedActions]);

  const filtered = useMemo(() => {
    let out = entries.filter((e) => activeFilter.match(e.entity_type || ''));
    if (activeActionTypes) {
      out = out.filter((e) => activeActionTypes.has(e.action_type));
    }
    return out;
  }, [entries, activeFilter, activeActionTypes]);

  // Action filter counts (total entries per option)
  const actionFilterCounts = useMemo(() => {
    if (!actionFilterOptions) return {} as Record<string, number>;
    const counts: Record<string, number> = {};
    for (const opt of actionFilterOptions) {
      const set = new Set(opt.matches);
      counts[opt.value] = entries.filter((e) => set.has(e.action_type)).length;
    }
    return counts;
  }, [entries, actionFilterOptions]);

  const toggleAction = (value: string) => {
    setSelectedActions((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  // Count per filter (for pill badges) — only calculate when filters are visible
  const filterCounts = useMemo(() => {
    if (hideFilters) return {};
    const counts: Record<string, number> = {};
    for (const f of ENTITY_FILTERS) {
      counts[f.value] =
        f.value === 'all'
          ? entries.length
          : entries.filter((e) => f.match(e.entity_type || '')).length;
    }
    return counts;
  }, [entries, hideFilters]);

  // Check if we have multiple entity types (filters only useful then)
  const uniqueEntityTypes = useMemo(() => {
    const types = new Set(entries.map((e) => e.entity_type).filter(Boolean));
    return types.size;
  }, [entries]);

  const showFilters = !hideFilters && uniqueEntityTypes > 1;

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          Activitate
        </h3>
      </div>

      {/* Action-based filter dropdown (multi-select Popover) — Customer pattern */}
      {actionFilterOptions && actionFilterOptions.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <Popover open={actionFilterOpen} onOpenChange={setActionFilterOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                role="combobox"
                className={cn(
                  'h-8 text-sm justify-between font-normal',
                  selectedActions.length > 0 && 'border-primary/50'
                )}
              >
                {selectedActions.length === 0
                  ? `Toate (${entries.length})`
                  : `${selectedActions.length} filtre active`}
                <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[220px] p-0" align="start">
              <div className="p-1">
                {actionFilterOptions
                  .filter((opt) => (actionFilterCounts[opt.value] || 0) > 0)
                  .map((opt) => {
                    const count = actionFilterCounts[opt.value] || 0;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        className="flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm"
                        onClick={() => toggleAction(opt.value)}
                      >
                        <Checkbox
                          checked={selectedActions.includes(opt.value)}
                          className="h-3.5 w-3.5 pointer-events-none"
                        />
                        <span className="flex-1 text-left">{opt.label}</span>
                        <span className="text-xs text-muted-foreground">{count}</span>
                      </button>
                    );
                  })}
                {selectedActions.length > 0 && (
                  <button
                    type="button"
                    className="flex items-center gap-1 w-full px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors rounded-sm"
                    onClick={() => setSelectedActions([])}
                  >
                    <X className="h-3 w-3" />
                    Resetează
                  </button>
                )}
              </div>
            </PopoverContent>
          </Popover>
          {selectedActions.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="text-sm h-8"
              onClick={() => setSelectedActions([])}
            >
              <X className="h-3 w-3 mr-1" />
              Resetează
            </Button>
          )}
        </div>
      )}

      {/* Filter pills — only show when multiple entity types exist */}
      {showFilters && (
        <div className="flex flex-wrap gap-3 mb-4">
          <Button
            size="sm"
            variant={filter === 'all' ? 'default' : 'outline'}
            className="h-8 text-sm px-2.5"
            onClick={() => setFilter('all')}
          >
            Toate ({entries.length})
          </Button>
          {ENTITY_FILTERS.filter((f) => f.value !== 'all').map((f) => {
            const count = filterCounts[f.value] || 0;
            if (count === 0) return null;
            return (
              <Button
                key={f.value}
                size="sm"
                variant={filter === f.value ? 'default' : 'outline'}
                className="h-8 text-sm px-2.5"
                onClick={() => setFilter(f.value)}
              >
                {f.label} ({count})
              </Button>
            );
          })}
        </div>
      )}

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Eroare la încărcarea activității.</p>
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Activity className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm text-muted-foreground">
            Nicio activitate de tip &bdquo;{activeFilter.label}&rdquo;.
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
              <div className="space-y-3">
                {group.entries.map((entry) => (
                  <ActivityEntry key={entry.id} entry={entry} actionConfig={actionConfig} />
                ))}
              </div>
            </div>
          ))}

          {/* Load more */}
          {hasMore && onLoadMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" size="sm" onClick={onLoadMore} className="text-xs">
                Încarcă mai multe
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
