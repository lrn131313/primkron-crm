import type { ActivityLogEntry } from '@/hooks/useCustomerActivityLog';
import { safeFormatDate } from '@/lib/utils';

function getActivityDotColor(actionType: string): string {
  if (actionType.startsWith('contract')) return 'bg-primary';
  if (actionType.startsWith('task')) return 'bg-amber-500';
  if (actionType.startsWith('car_reserved') || actionType.startsWith('car_reservation'))
    return 'bg-purple-500';
  if (actionType.startsWith('car')) return 'bg-blue-500';
  if (actionType.startsWith('service')) return 'bg-green-500';
  if (actionType.startsWith('deal')) return 'bg-emerald-500';
  if (actionType.startsWith('test_drive')) return 'bg-cyan-500';
  return 'bg-muted-foreground';
}

export function ActivityTimeline({ entries }: { entries: ActivityLogEntry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-8">
        Nicio activitate înregistrată.
      </p>
    );
  }

  return (
    <div className="relative pl-6 space-y-4">
      <div className="absolute left-2 top-2 bottom-2 w-px bg-border" />
      {entries.map((entry) => {
        const dotColor = getActivityDotColor(entry.action_type);
        return (
          <div key={entry.id} className="relative flex items-start gap-3">
            <div
              className={`absolute -left-6 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-background ${dotColor}`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm">{entry.description?.replace(/\s*\(cancelled\)\s*/gi, '')}</p>
              <p className="text-xs text-muted-foreground">
                {entry.user_name && <span>{entry.user_name} &middot; </span>}
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
