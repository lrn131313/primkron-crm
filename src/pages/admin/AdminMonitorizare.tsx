import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { AdminSystemStatus } from '@/components/admin/AdminSystemStatus';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { useMonitorStatus } from '@/hooks/useMonitorStatus';
import { DEEP_LINKS, type MonitorGroup } from '@/lib/monitorLinks';
import type { ServiceHealth } from '@/lib/monitorStatus';
import { isPlatformOwner } from '@/lib/platformOwner';
import { cn } from '@/lib/utils';

const HEALTH_DOT: Record<ServiceHealth, string> = {
  up: 'bg-emerald-500',
  down: 'bg-red-500',
  paused: 'bg-slate-400',
  unknown: 'bg-muted-foreground/40',
};
const HEALTH_LABEL: Record<ServiceHealth, string> = {
  up: 'Operațional',
  down: 'Picat',
  paused: 'Pauză',
  unknown: 'Necunoscut',
};

type Tone = 'ok' | 'warn' | 'down';

function KpiCard({ label, value, tone }: { label: string; value: string | number; tone: Tone }) {
  const icon =
    tone === 'ok' ? (
      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
    ) : tone === 'down' ? (
      <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
    ) : (
      <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
    );
  return (
    <Card>
      <CardContent className="pt-4 pb-4 px-4">
        <div className="flex items-center gap-3">
          <div className="rounded-md p-2 bg-muted">{icon}</div>
          <div>
            <p className="text-base font-bold leading-tight tabular-nums">{value}</p>
            <p className="text-xs text-muted-foreground leading-tight">{label}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function GroupLinks({ group, title }: { group: MonitorGroup; title: string }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground mb-2">{title}</p>
      <div className="flex flex-wrap gap-2">
        {DEEP_LINKS.filter((l) => l.group === group).map((l) => (
          <Button key={l.key} variant="outline" size="sm" className="h-8" asChild>
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              <l.icon className="h-4 w-4 mr-2" />
              {l.label}
              <ExternalLink className="h-3 w-3 ml-1.5 opacity-50" />
            </a>
          </Button>
        ))}
      </div>
    </div>
  );
}

export default function AdminMonitorizare() {
  const { data, isLoading, isError, isFetching, refetch } = useMonitorStatus();
  const { user } = useAuth();
  // Only the platform owner sees links into PrimKron's own infra consoles —
  // other saas_admins get the live status board, not the console deep-links.
  const isOwner = isPlatformOwner(user?.email);
  const online = data?.online ?? { up: 0, total: 0 };
  const incidents = data?.incidents ?? [];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Monitorizare"
        description="Starea live a serviciilor + acces rapid la toate dashboard-urile."
        action={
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
        }
      />

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3">
        <KpiCard
          label="Servicii online"
          value={`${online.up}/${online.total}`}
          tone={online.total > 0 && online.up === online.total ? 'ok' : 'warn'}
        />
        <KpiCard
          label="Incidente active"
          value={incidents.length}
          tone={incidents.length === 0 ? 'ok' : 'down'}
        />
        <KpiCard
          label="Sursă date"
          value={data?.configured ? 'Better Stack' : 'Neconfigurat'}
          tone={data?.configured ? 'ok' : 'warn'}
        />
      </div>

      <Card className="shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">Servicii monitorizate</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {isLoading ? (
            <AdminStateBlock variant="loading" />
          ) : isError ? (
            <AdminStateBlock
              variant="error"
              message="Status indisponibil. Link-urile rămân funcționale mai jos."
              onRetry={() => refetch()}
            />
          ) : (
            <div className="divide-y">
              {(data?.services ?? []).map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn('h-2.5 w-2.5 rounded-full shrink-0', HEALTH_DOT[s.health])}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-tight">{s.label}</p>
                      <p className="text-xs text-muted-foreground leading-tight">
                        {s.lastCheckedAt
                          ? `Verificat ${formatDistanceToNow(new Date(s.lastCheckedAt), { locale: ro, addSuffix: true })}`
                          : 'Fără date de verificare'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-medium text-muted-foreground">
                      {HEALTH_LABEL[s.health]}
                    </span>
                    {isOwner && (
                      <Button variant="ghost" size="sm" className="h-8" asChild>
                        <a href={s.dashboardUrl} target="_blank" rel="noopener noreferrer">
                          Deschide
                          <ExternalLink className="h-3 w-3 ml-1.5 opacity-50" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isLoading && data?.configured === false && (
            <p className="text-[11px] text-muted-foreground mt-3">
              Better Stack nu e configurat încă — setează secretul BETTERSTACK_API_TOKEN. Link-urile
              de mai jos funcționează deja.
            </p>
          )}
        </CardContent>
      </Card>

      {incidents.length > 0 && (
        <Card className="shadow-sm border-red-200 dark:border-red-900/50">
          <CardHeader>
            <CardTitle className="text-base text-red-600 dark:text-red-400">
              Incidente active
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-2">
            {incidents.map((i) => (
              <div key={i.id} className="text-sm">
                <span className="font-medium">{i.title}</span>
                {i.cause && <span className="text-muted-foreground"> — {i.cause}</span>}
                {i.startedAt && (
                  <span className="text-xs text-muted-foreground block">
                    Început{' '}
                    {formatDistanceToNow(new Date(i.startedAt), { locale: ro, addSuffix: true })}
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {isOwner && (
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Dashboard-uri externe</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            <GroupLinks group="operational" title="Operațional" />
            <GroupLinks group="servicii" title="Servicii" />
          </CardContent>
        </Card>
      )}

      <AdminSystemStatus />
    </div>
  );
}
