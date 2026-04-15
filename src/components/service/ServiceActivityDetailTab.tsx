import type { LucideIcon } from 'lucide-react';
import { Activity, History, Loader2, Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { useMemo } from 'react';
import type { ServiceActivityLogEntry } from '@/hooks/useServiceActivityLog';
import { safeFormatDate } from '@/lib/utils';

interface ServiceActivityDetailTabProps {
  entries: ServiceActivityLogEntry[];
  isLoading: boolean;
}

interface ActionConfig {
  icon: LucideIcon;
  bg: string;
}

const ACTION_CONFIG: Record<string, ActionConfig> = {
  service_created: { icon: Plus, bg: 'bg-emerald-500' },
  service_updated: { icon: Pencil, bg: 'bg-blue-500' },
  service_status_changed: { icon: Wrench, bg: 'bg-indigo-500' },
  service_deleted: { icon: Trash2, bg: 'bg-red-500' },
};

const DEFAULT_ACTION: ActionConfig = { icon: Activity, bg: 'bg-muted-foreground' };

function getActionConfig(actionType: string | null | undefined): ActionConfig {
  if (!actionType) return DEFAULT_ACTION;
  return ACTION_CONFIG[actionType] || DEFAULT_ACTION;
}

export function ServiceActivityDetailTab({ entries, isLoading }: ServiceActivityDetailTabProps) {
  const groupedEntries = useMemo(() => {
    return entries.reduce<Record<string, ServiceActivityLogEntry[]>>((groups, entry) => {
      const key = entry.created_at
        ? safeFormatDate(entry.created_at, 'dd MMM yyyy') || 'Fără dată'
        : 'Fără dată';
      groups[key] = groups[key] || [];
      groups[key].push(entry);
      return groups;
    }, {});
  }, [entries]);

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
        <div className="space-y-5">
          {Object.entries(groupedEntries).map(([day, dayEntries]) => (
            <div key={day} className="space-y-2">
              <h4 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {day}
              </h4>
              <div className="space-y-2">
                {dayEntries.map((entry) => {
                  const { icon: Icon, bg } = getActionConfig(entry.action_type);
                  return (
                    <div
                      key={entry.id}
                      className="flex items-start gap-3 rounded-md border border-border/60 bg-muted/30 px-3 py-2.5"
                    >
                      <div
                        className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center ${bg}`}
                      >
                        <Icon className="h-3.5 w-3.5 text-white" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          {entry.description || entry.action_type || 'Activitate'}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {entry.user_name || 'Sistem'}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {safeFormatDate(entry.created_at, 'HH:mm') || '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
