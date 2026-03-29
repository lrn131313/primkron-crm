import { differenceInDays, startOfDay, subDays } from 'date-fns';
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
import type { LucideIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { type ActivityLogEntry, useCustomerActivityLog } from '@/hooks/useCustomerActivityLog';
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
  tasks: {
    icon: ClipboardList,
    bg: 'bg-amber-500',
    label: 'Sarcini',
    route: (id) => `/tasks/${id}`,
  },
  notes: { icon: StickyNote, bg: 'bg-purple-500', label: 'Note', route: undefined },
  contracts: {
    icon: FileText,
    bg: 'bg-primary',
    label: 'Contracte',
    route: (id) => `/documente/${id}`,
  },
  cars: { icon: Car, bg: 'bg-blue-500', label: 'Mașini', route: (id) => `/cars/${id}` },
  customers: {
    icon: Users,
    bg: 'bg-emerald-500',
    label: 'Clienți',
    route: (id) => `/customers/${id}`,
  },
  customer: {
    icon: Users,
    bg: 'bg-emerald-500',
    label: 'Clienți',
    route: (id) => `/customers/${id}`,
  },
  test_drive: {
    icon: Route,
    bg: 'bg-orange-500',
    label: 'Test Drive',
    route: (id) => `/test-drives/${id}`,
  },
  test_drives: {
    icon: Route,
    bg: 'bg-orange-500',
    label: 'Test Drive',
    route: (id) => `/test-drives/${id}`,
  },
  communication: { icon: MessageSquare, bg: 'bg-sky-500', label: 'Comunicare', route: undefined },
  service_orders: {
    icon: Wrench,
    bg: 'bg-green-500',
    label: 'Service',
    route: (id) => `/service/${id}`,
  },
  sale: { icon: DollarSign, bg: 'bg-teal-500', label: 'Vânzări', route: (id) => `/sales/${id}` },
  sale_payments: {
    icon: CreditCard,
    bg: 'bg-teal-500',
    label: 'Plăți',
    route: (id) => `/sales/${id}`,
  },
  sales_pipeline: {
    icon: GitBranch,
    bg: 'bg-indigo-500',
    label: 'Pipeline',
    route: (id) => `/pipeline/deals/${id}`,
  },
  reservations: { icon: CalendarCheck, bg: 'bg-pink-500', label: 'Rezervări', route: undefined },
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

  const groups: {
    today: ActivityLogEntry[];
    yesterday: ActivityLogEntry[];
    thisWeek: ActivityLogEntry[];
    older: ActivityLogEntry[];
  } = { today: [], yesterday: [], thisWeek: [], older: [] };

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
      <div
        className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${config.bg}`}
      >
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
      counts[f.value] =
        f.value === 'all'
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
