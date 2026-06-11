import { MONITORED_SERVICES, type MonitoredService } from '@/lib/monitorLinks';

/** Trimmed shapes returned by the `monitor-widgets` edge function (keep in sync with it). */
export interface VercelWidget {
  state: string; // READY | ERROR | BUILDING | QUEUED | CANCELED | UNKNOWN
  commitMessage: string;
  commitSha: string;
  createdAt: string | null;
}
export interface SentryIssue {
  title: string;
  count: number;
  permalink: string | null;
}
export interface SentryWidget {
  errors24h: number | null;
  topIssues: SentryIssue[];
}
export interface ResendWidget {
  sent7d: number;
  bounced7d: number;
  lastSubject: string | null;
  lastAt: string | null;
}
export interface UptimeEntry {
  url: string;
  /** 30-day SLA availability, percent. */
  availability: number | null;
  lastResponseMs: number | null;
}
export interface WidgetsConfigured {
  vercel: boolean;
  sentry: boolean;
  resend: boolean;
  betterstack: boolean;
}
export interface MonitorWidgetsPayload {
  vercel: VercelWidget | null;
  sentry: SentryWidget | null;
  resend: ResendWidget | null;
  uptime: UptimeEntry[];
  configured: WidgetsConfigured;
  fetchedAt: string | null;
}

export interface ServiceUptime {
  availability: number | null;
  lastResponseMs: number | null;
}

/** Bind Better Stack uptime entries to registered services (URL substring —
 *  same rule the status grid uses). Services without a monitor get no entry. */
export function bindUptime(
  uptime: UptimeEntry[],
  services: MonitoredService[] = MONITORED_SERVICES
): Record<string, ServiceUptime> {
  const out: Record<string, ServiceUptime> = {};
  for (const svc of services) {
    const m = uptime.find((u) => u.url.includes(svc.matchUrl));
    if (m) out[svc.key] = { availability: m.availability, lastResponseMs: m.lastResponseMs };
  }
  return out;
}

export const EMPTY_WIDGETS: MonitorWidgetsPayload = {
  vercel: null,
  sentry: null,
  resend: null,
  uptime: [],
  configured: { vercel: false, sentry: false, resend: false, betterstack: false },
  fetchedAt: null,
};
