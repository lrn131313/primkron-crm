import { startOfDay, subDays } from 'date-fns';
import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Calendar,
  History,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import type { ServiceActivityLogEntry } from '@/hooks/useServiceActivityLog';
import { safeFormatDate } from '@/lib/utils';

interface ServiceActivityDetailTabProps {
  entries: ServiceActivityLogEntry[];
  isLoading: boolean;
  hasMore?: boolean;
  isFetchingMore?: boolean;
  onLoadMore?: () => void;
}

interface ActionConfig {
  icon: LucideIcon;
  bg: string;
}

const ACTION_CONFIG: Record<string, ActionConfig> = {
  service_created: { icon: Plus, bg: 'bg-emerald-500' },
  service_updated: { icon: Pencil, bg: 'bg-blue-500' },
  service_status_changed: { icon: Wrench, bg: 'bg-green-500' },
  service_deleted: { icon: Trash2, bg: 'bg-red-500' },
  note_created: { icon: MessageSquare, bg: 'bg-purple-500' },
  note_updated: { icon: Pencil, bg: 'bg-purple-500' },
  note_deleted: { icon: Trash2, bg: 'bg-purple-500' },
};

const DEFAULT_ACTION: ActionConfig = { icon: Activity, bg: 'bg-muted-foreground' };

function getActionConfig(actionType: string | null | undefined): ActionConfig {
  if (!actionType) return DEFAULT_ACTION;
  return ACTION_CONFIG[actionType] || DEFAULT_ACTION;
}

function groupByRelativeTime(entries: ServiceActivityLogEntry[]) {
  const now = new Date();
  const today = startOfDay(now);
  const weekAgo = subDays(today, 7);
  const twoWeeksAgo = subDays(today, 14);
  const monthAgo = subDays(today, 30);

  const groups: {
    week: ServiceActivityLogEntry[];
    twoWeeks: ServiceActivityLogEntry[];
    month: ServiceActivityLogEntry[];
    older: ServiceActivityLogEntry[];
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

function ServiceActivityEntry({ entry }: { entry: ServiceActivityLogEntry }) {
  const { icon: Icon, bg } = getActionConfig(entry.action_type);
  return (
    <div className="flex items-start gap-3 rounded-md py-3 px-3 border border-border/60 bg-muted/50 hover:bg-muted/70 transition-all">
      <div className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${bg}`}>
        <Icon className="h-3.5 w-3.5 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">
          {entry.description || entry.action_type || 'Activitate'}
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
    </div>
  );
}

export function ServiceActivityDetailTab({
  entries,
  isLoading,
  hasMore = false,
  isFetchingMore = false,
  onLoadMore,
}: ServiceActivityDetailTabProps) {
  const groups = useMemo(() => groupByRelativeTime(entries), [entries]);

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <History className="h-4 w-4 text-primary" />
          Activitate
        </h3>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <History className="mb-3 h-12 w-12 text-muted-foreground/40" />
          <p className="text-sm text-muted-foreground">
            Nu există activitate pentru această comandă.
          </p>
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
                  <ServiceActivityEntry key={entry.id} entry={entry} />
                ))}
              </div>
            </div>
          ))}
          {hasMore && onLoadMore ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={onLoadMore}
                disabled={isFetchingMore}
                className="h-8 text-sm"
              >
                {isFetchingMore ? 'Se încarcă...' : 'Arată mai multe'}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
