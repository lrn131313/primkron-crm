import { Activity, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { useMonitorStatus } from '@/hooks/useMonitorStatus';
import { cn } from '@/lib/utils';

/** Compact dashboard entry into the full Monitorizare page. */
export function AdminSystemStatusCard() {
  const { data } = useMonitorStatus();
  const online = data?.online ?? { up: 0, total: 0 };
  const incidentCount = data?.incidents.length ?? 0;
  const allUp = online.total > 0 && online.up === online.total;
  const dotClass = !data
    ? 'bg-muted-foreground/40'
    : incidentCount > 0 || !allUp
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const detail =
    data?.configured === false
      ? 'Monitorizare neconfigurată'
      : `${online.up}/${online.total} servicii online${incidentCount > 0 ? ` · ${incidentCount} incidente` : ''}`;

  return (
    <Link to="/administrare/monitorizare" className="block">
      <Card className="transition-opacity hover:opacity-90">
        <CardContent className="pt-4 pb-4 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="rounded-md p-2 bg-muted">
              <Activity className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium leading-tight">Stare sistem</p>
              <p className="text-xs text-muted-foreground leading-tight">{detail}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={cn('h-2.5 w-2.5 rounded-full', dotClass)} aria-hidden="true" />
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
