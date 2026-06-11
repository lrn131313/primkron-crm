// src/components/admin/MonitorWidgets.tsx
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { ExternalLink, Mail, ShieldAlert, Triangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DEEP_LINKS, type DeepLink } from '@/lib/monitorLinks';
import type { MonitorWidgetsPayload } from '@/lib/monitorWidgets';
import { cn } from '@/lib/utils';

/** Deep-link keys replaced by live widget cards — excluded from "Alte console". */
const WIDGET_KEYS = ['vercel', 'sentry', 'resend'];

const DEPLOY_STATE: Record<string, { label: string; dot: string }> = {
  READY: { label: 'Ready', dot: 'bg-emerald-500' },
  ERROR: { label: 'Eroare', dot: 'bg-red-500' },
  BUILDING: { label: 'Building', dot: 'bg-amber-500' },
  QUEUED: { label: 'În coadă', dot: 'bg-amber-500' },
  CANCELED: { label: 'Anulat', dot: 'bg-slate-400' },
};

function linkFor(key: string): string {
  return DEEP_LINKS.find((l) => l.key === key)?.url ?? '#';
}

function ago(iso: string | null): string | null {
  if (!iso) return null;
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? null : formatDistanceToNow(t, { locale: ro, addSuffix: true });
}

function WidgetShell({
  icon: Icon,
  title,
  href,
  children,
}: {
  icon: DeepLink['icon'];
  title: string;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
          <a href={href} target="_blank" rel="noopener noreferrer">
            Deschide
            <ExternalLink className="h-3 w-3 ml-1 opacity-50" />
          </a>
        </Button>
      </CardHeader>
      <CardContent className="pt-0">{children}</CardContent>
    </Card>
  );
}

function Unavailable({ configured }: { configured: boolean }) {
  return (
    <p className="text-xs text-muted-foreground py-2">
      {configured ? 'Indisponibil momentan.' : 'Neconfigurat — lipsește tokenul API.'}
    </p>
  );
}

export function MonitorWidgets({ data }: { data: MonitorWidgetsPayload }) {
  const deploy = data.vercel ? (DEPLOY_STATE[data.vercel.state] ?? DEPLOY_STATE.CANCELED) : null;
  const deployAge = ago(data.vercel?.createdAt ?? null);
  const lastEmailAge = ago(data.resend?.lastAt ?? null);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <WidgetShell icon={Triangle} title="Vercel — ultimul deploy" href={linkFor('vercel')}>
          {data.vercel && deploy ? (
            <div className="space-y-1">
              <p className="text-sm font-medium flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', deploy.dot)} aria-hidden="true" />
                {deploy.label}
                {deployAge && (
                  <span className="text-xs font-normal text-muted-foreground">{deployAge}</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {data.vercel.commitSha && (
                  <span className="font-mono mr-1.5">{data.vercel.commitSha}</span>
                )}
                {data.vercel.commitMessage || 'Fără mesaj de commit'}
              </p>
            </div>
          ) : (
            <Unavailable configured={data.configured.vercel} />
          )}
        </WidgetShell>

        <WidgetShell icon={ShieldAlert} title="Sentry — erori 24h" href={linkFor('sentry')}>
          {data.sentry ? (
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {data.sentry.errors24h ?? '–'}{' '}
                <span className="text-xs font-normal text-muted-foreground">evenimente în 24h</span>
              </p>
              {data.sentry.topIssues.length > 0 ? (
                <ul className="space-y-0.5">
                  {data.sentry.topIssues.map((i) => (
                    <li
                      key={i.permalink ?? i.title}
                      className="text-xs text-muted-foreground truncate"
                    >
                      {i.title} · {i.count}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Nicio eroare nerezolvată.</p>
              )}
            </div>
          ) : (
            <Unavailable configured={data.configured.sentry} />
          )}
        </WidgetShell>

        <WidgetShell icon={Mail} title="Resend — email-uri" href={linkFor('resend')}>
          {data.resend ? (
            <div className="space-y-1">
              <p className="text-sm font-medium">
                {data.resend.sent7d}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  trimise în 7 zile ·
                </span>{' '}
                <span className={cn(data.resend.bounced7d > 0 && 'text-red-600 dark:text-red-400')}>
                  {data.resend.bounced7d} bounce
                </span>
              </p>
              {data.resend.lastSubject && (
                <p className="text-xs text-muted-foreground truncate">
                  Ultimul: {data.resend.lastSubject}
                  {lastEmailAge ? ` · ${lastEmailAge}` : ''}
                </p>
              )}
            </div>
          ) : (
            <Unavailable configured={data.configured.resend} />
          )}
        </WidgetShell>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Alte console</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex flex-wrap gap-2">
            {DEEP_LINKS.filter((l) => !WIDGET_KEYS.includes(l.key)).map((l) => (
              <Button
                key={`${l.group}:${l.key}`}
                variant="outline"
                size="sm"
                className="h-8"
                asChild
              >
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  <l.icon className="h-4 w-4 mr-2" />
                  {l.label}
                  <ExternalLink className="h-3 w-3 ml-1.5 opacity-50" />
                </a>
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
