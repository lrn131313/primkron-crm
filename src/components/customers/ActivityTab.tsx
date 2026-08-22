import { useQuery } from '@tanstack/react-query';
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
  FileText,
  History,
  Lock,
  MessageSquare,
  Phone,
  Receipt,
  TrendingUp,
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
import {
  type ActivityLogEntry,
  PAGE_SIZE,
  useCustomerActivityLog,
} from '@/hooks/useCustomerActivityLog';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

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
  tasks: {
    icon: ClipboardList,
    bg: 'bg-amber-500',
    label: 'Sarcini',
    route: (id) => `/sarcini/${id}`,
  },
  notes: { icon: MessageSquare, bg: 'bg-purple-500', label: 'Note', route: undefined },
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
    icon: Car,
    bg: 'bg-orange-500',
    label: 'Test Drive',
    route: (id) => `/test-drive/${id}`,
  },
  communication: { icon: Phone, bg: 'bg-sky-500', label: 'Comunicare', route: undefined },
  service_orders: {
    icon: Wrench,
    bg: 'bg-green-500',
    label: 'Service',
    route: (id) => `/service/${id}`,
  },
  sale: { icon: TrendingUp, bg: 'bg-teal-500', label: 'Vânzări', route: (id) => `/vanzari/${id}` },
  sale_payments: {
    icon: TrendingUp,
    bg: 'bg-teal-500',
    label: 'Plăți',
    route: (id) => `/vanzari/${id}`,
  },
  sales_pipeline: {
    icon: TrendingUp,
    bg: 'bg-indigo-500',
    label: 'Pipeline',
    route: (id) => `/pipeline/oportunitati/${id}`,
  },
  reservations: { icon: Lock, bg: 'bg-pink-500', label: 'Rezervări', route: undefined },
  car_reservations: { icon: Lock, bg: 'bg-pink-500', label: 'Rezervări', route: undefined },
  // Cuvântul pe care-l scrie baza e `invoice` (singular) — sub `invoices`
  // configurarea n-a fost folosită niciodată, iar rândul ieșea drept
  // „Altele", fără link. Măsurat 22 aug 2026: 3 rânduri în bază.
  invoice: { icon: Receipt, bg: 'bg-blue-500', label: 'Facturi', route: (id) => `/facturi/${id}` },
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
  { value: 'service', label: 'Service', match: (t) => t === 'service_orders' },
  {
    value: 'sales',
    label: 'Vânzări',
    match: (t) => ['sale', 'sale_payments', 'sales_pipeline'].includes(t),
  },
  {
    value: 'reserv',
    label: 'Rezervări',
    match: (t) => t === 'reservations' || t === 'car_reservations',
  },
];

// Map filter values to DB entity_type values for server-side filtering
const FILTER_TO_ENTITY_TYPES: Record<string, string[]> = {
  tasks: ['tasks'],
  notes: ['notes'],
  contracts: ['contracts'],
  cars: ['cars'],
  // 'test_drives' (plural) a ieșit pe 22 aug 2026: era scrierea sub care
  // `useContractMutations` punea acordurile și pe care n-o citea nimeni.
  // Acordurile stau acum sub 'contracts', unde le caută omul.
  td: ['test_drive'],
  comm: ['communication'],
  service: ['service_orders'],
  sales: ['sale', 'sale_payments', 'sales_pipeline'],
  reserv: ['reservations', 'car_reservations'],
};

// --- Helpers ---

function getEntityConfig(entityType: string | null): EntityConfig {
  if (!entityType) return DEFAULT_CONFIG;
  return ENTITY_CONFIG[entityType] || DEFAULT_CONFIG;
}

function groupByDay(entries: ActivityLogEntry[]) {
  const now = new Date();
  const today = startOfDay(now);
  const weekAgo = subDays(today, 7);
  const twoWeeksAgo = subDays(today, 14);
  const monthAgo = subDays(today, 30);

  const groups: {
    week: ActivityLogEntry[];
    twoWeeks: ActivityLogEntry[];
    month: ActivityLogEntry[];
    older: ActivityLogEntry[];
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

function ActivityEntry({ entry }: { entry: ActivityLogEntry }) {
  const navigate = useNavigate();
  const config = getEntityConfig(entry.entity_type);
  const Icon = config.icon;
  const hasLink = !!(entry.entity_id && config.route);
  const entityRoute = hasLink ? config.route!(entry.entity_id!) : '';

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: accessible via role+tabIndex+onKeyDown
    <div
      className={`flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/30 transition-all ${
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
      <div
        className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${config.bg}`}
      >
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
              <span className="text-muted-foreground/40">•</span>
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

export function ActivityTab({ customerId, enabled }: ActivityTabProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [filterOpen, setFilterOpen] = useState(false);

  // Convert selected filter keys to DB entity_type values for server-side filtering
  const serverEntityTypes = useMemo(() => {
    if (selectedTypes.length === 0) return undefined;
    return selectedTypes.flatMap((key) => FILTER_TO_ENTITY_TYPES[key] || []);
  }, [selectedTypes]);

  const { data, isLoading, error } = useCustomerActivityLog(
    customerId,
    enabled,
    limit,
    serverEntityTypes
  );
  const activityLog = data?.items ?? [];
  const hasMore = data?.hasMore ?? false;

  // Real counts from DB (not limited by pagination)
  const { data: dbCounts = {} } = useQuery({
    queryKey: ['activity-counts', customerId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_activity_counts', {
        p_customer_id: customerId,
      });
      if (error) throw error;
      return (data as Record<string, number>) ?? {};
    },
    enabled,
  });

  const toggleType = (value: string) => {
    setSelectedTypes((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  // No client-side filtering needed — server returns only matching types
  const filtered = activityLog;

  const groups = useMemo(() => groupByDay(filtered), [filtered]);

  // Count per filter from real DB totals
  const totalAll = useMemo(() => Object.values(dbCounts).reduce((a, b) => a + b, 0), [dbCounts]);
  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const f of ENTITY_FILTERS) {
      if (f.value === 'all') {
        counts[f.value] = totalAll;
      } else {
        // Sum all entity_types that match this filter
        counts[f.value] = Object.entries(dbCounts).reduce(
          (sum, [entityType, cnt]) => (f.match(entityType) ? sum + cnt : sum),
          0
        );
      }
    }
    return counts;
  }, [dbCounts, totalAll]);

  if (!enabled) return null;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      {/* Header — h-8 matches other tabs that have an action button (Button size="xs" = h-7, with flex centering → ~32px row) */}
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          Activitate
        </h3>
      </div>

      {/* Filter dropdown — multi-select */}
      <div className="flex items-center gap-2 mb-4">
        <Popover open={filterOpen} onOpenChange={setFilterOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              role="combobox"
              className={cn(
                'h-8 text-sm justify-between font-normal',
                selectedTypes.length > 0 && 'border-primary/50'
              )}
            >
              {selectedTypes.length === 0
                ? `Toate (${totalAll})`
                : `${selectedTypes.length} filtre active`}
              <ChevronsUpDown className="ml-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[200px] p-0" align="start">
            <div className="p-1">
              {ENTITY_FILTERS.filter(
                (f) => f.value !== 'all' && (filterCounts[f.value] || 0) > 0
              ).map((f) => {
                const count = filterCounts[f.value] || 0;
                return (
                  <label
                    key={f.value}
                    className="flex items-center gap-2 w-full px-2.5 py-1.5 text-sm hover:bg-muted transition-colors rounded-sm cursor-pointer"
                  >
                    <Checkbox
                      checked={selectedTypes.includes(f.value)}
                      onCheckedChange={() => toggleType(f.value)}
                      className="h-3.5 w-3.5"
                    />
                    <span className="flex-1 text-left">{f.label}</span>
                    <span className="text-xs text-muted-foreground">{count}</span>
                  </label>
                );
              })}
              {selectedTypes.length > 0 && (
                <button
                  type="button"
                  className="flex items-center gap-1 w-full px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors rounded-sm"
                  onClick={() => setSelectedTypes([])}
                >
                  <X className="h-3 w-3" />
                  Resetează
                </button>
              )}
            </div>
          </PopoverContent>
        </Popover>
        {selectedTypes.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="text-sm h-8"
            onClick={() => setSelectedTypes([])}
          >
            <X className="h-3 w-3 mr-1" />
            Resetează
          </Button>
        )}
      </div>

      {/* Log entries feed — identical structure to CustomerCommunicationTab */}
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
      ) : activityLog.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <Activity className="h-12 w-12 text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">Nicio activitate înregistrată.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <p className="text-sm text-muted-foreground">
            Nicio activitate pentru filtrele selectate în ultimele {limit} de înregistrări.
          </p>
          <Button variant="link" size="sm" onClick={() => setSelectedTypes([])} className="mt-1">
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
                  <ActivityEntry key={entry.id} entry={entry} />
                ))}
              </div>
            </div>
          ))}

          {/* Load more */}
          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                className="text-sm h-8"
              >
                Încarcă mai multe
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
