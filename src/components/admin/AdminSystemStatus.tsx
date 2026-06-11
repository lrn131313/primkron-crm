import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Gauge,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useSystemStatus } from '@/hooks/useSystemStatus';
import { isPlatformOwner } from '@/lib/platformOwner';
import { cn } from '@/lib/utils';

type Health = 'ok' | 'degraded' | 'down';

const HEALTH_META: Record<Health, { label: string; dot: string; text: string }> = {
  ok: {
    label: 'Operațional',
    dot: 'bg-emerald-500',
    text: 'text-emerald-600 dark:text-emerald-400',
  },
  degraded: { label: 'Degradat', dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
  down: { label: 'Picat', dot: 'bg-red-500', text: 'text-red-600 dark:text-red-400' },
};

function StatusRow({
  icon: Icon,
  label,
  detail,
  health,
}: {
  icon: typeof Database;
  label: string;
  detail: string;
  health: Health;
}) {
  const meta = HEALTH_META[health];
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="rounded-md p-2 bg-muted">
          <Icon className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium leading-tight">{label}</p>
          <p className="text-xs text-muted-foreground leading-tight truncate">{detail}</p>
        </div>
      </div>
      <div className={cn('flex items-center gap-1.5 shrink-0 text-xs font-medium', meta.text)}>
        <span className={cn('h-2 w-2 rounded-full', meta.dot)} aria-hidden="true" />
        {meta.label}
      </div>
    </div>
  );
}

export function AdminSystemStatus() {
  const { data, isLoading, isFetching, refetch } = useSystemStatus();
  const { user } = useAuth();
  // External-tooling card reveals which infra services PrimKron runs — owner-only,
  // hidden from other saas_admins (consistent with the Monitorizare deep-links).
  const isOwner = isPlatformOwner(user?.email);

  const apiHealth: Health = !data?.apiOk ? 'down' : data.apiLatencyMs > 600 ? 'degraded' : 'ok';

  const heartbeatHealth: Health = data?.apiOk ? 'ok' : 'down';

  const overallDown = data && !data.apiOk;
  const overallDegraded = apiHealth === 'degraded';

  const checkedLabel = data
    ? `Verificat ${formatDistanceToNow(new Date(data.checkedAt), { locale: ro, addSuffix: true })}`
    : 'Se verifică…';

  const activityDetail =
    data?.lastActivityAt != null
      ? `Ultima activitate ${formatDistanceToNow(new Date(data.lastActivityAt), { locale: ro, addSuffix: true })}`
      : data?.apiOk
        ? 'Fără activitate recentă'
        : 'Indisponibil';

  return (
    <div className="space-y-4">
      <Card className="shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base flex items-center gap-2">
            {overallDown ? (
              <XCircle className="h-5 w-5 text-red-500" />
            ) : overallDegraded ? (
              <AlertTriangle className="h-5 w-5 text-amber-500" />
            ) : (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            )}
            {overallDown
              ? 'Probleme detectate'
              : overallDegraded
                ? 'Performanță degradată'
                : 'Toate sistemele operaționale'}
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={cn('h-4 w-4 mr-2', isFetching && 'animate-spin')} />
            Reîmprospătează
          </Button>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <p className="text-sm text-muted-foreground py-4">Se verifică starea sistemului…</p>
          ) : (
            <>
              <div className="divide-y">
                <StatusRow
                  icon={Database}
                  label="API & bază de date"
                  detail={
                    data?.apiOk
                      ? `Răspuns în ${data.apiLatencyMs} ms`
                      : 'Conexiune eșuată către Supabase'
                  }
                  health={apiHealth}
                />
                <StatusRow
                  icon={Activity}
                  label="Heartbeat activitate"
                  detail={activityDetail}
                  health={heartbeatHealth}
                />
              </div>
              <p className="text-[11px] text-muted-foreground mt-3">
                {checkedLabel} · reîmprospătare automată la 20s
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {isOwner && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Monitorizare externă</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ExternalRow
              icon={ShieldAlert}
              title="Sentry — erori & performanță"
              note="Activ. Capturează excepții frontend/edge și traces."
              health="ok"
            />
            <ExternalRow
              icon={Gauge}
              title="Uptime extern — Better Stack"
              note="Activ — Better Stack verifică app, API/DB (/health) și semnături la 3 min, cu alertă pe email."
              health="ok"
            />
            <ExternalRow
              icon={Activity}
              title="Grafana — metrici detaliate"
              note="Activ — Grafana Cloud (integrarea Supabase) scrapează Metrics API la 1 min: CPU, conexiuni, IO, WAL."
              health="ok"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ExternalRow({
  icon: Icon,
  title,
  note,
  health,
}: {
  icon: typeof Database;
  title: string;
  note: string;
  health: Health;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <Icon className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-medium leading-tight">{title}</p>
          <p className="text-xs text-muted-foreground leading-tight">{note}</p>
        </div>
      </div>
      <span
        className={cn(
          'shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full border',
          health === 'ok'
            ? 'text-emerald-600 border-emerald-200 bg-emerald-50 dark:text-emerald-400 dark:border-emerald-900 dark:bg-emerald-950'
            : 'text-amber-600 border-amber-200 bg-amber-50 dark:text-amber-400 dark:border-amber-900 dark:bg-amber-950'
        )}
      >
        {health === 'ok' ? 'Activ' : 'Recomandat'}
      </span>
    </div>
  );
}
