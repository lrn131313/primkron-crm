import { MONITORED_SERVICES, type MonitoredService } from '@/lib/monitorLinks';

/** Trimmed shapes returned by the `monitor-status` edge function (keep in sync with it). */
export interface RawMonitor {
  id: string;
  url: string;
  name: string;
  status: string; // up | down | paused | pending | maintenance | validating
  lastCheckedAt: string | null;
}
export interface RawIncident {
  id: string;
  name: string;
  cause: string | null;
  status: string;
  startedAt: string | null;
  resolvedAt: string | null;
  url: string | null;
}
export interface MonitorStatusPayload {
  monitors: RawMonitor[];
  incidents: RawIncident[];
  configured: boolean;
  fetchedAt: string;
}

export type ServiceHealth = 'up' | 'down' | 'paused' | 'unknown';

export interface ServiceStatus {
  key: string;
  label: string;
  dashboardUrl: string;
  health: ServiceHealth;
  lastCheckedAt: string | null;
}

export interface IncidentSummary {
  id: string;
  title: string;
  cause: string | null;
  startedAt: string | null;
  url: string | null;
}

/** Map a Better Stack monitor status string to our 4-state health. */
export function toServiceHealth(status: string): ServiceHealth {
  switch (status) {
    case 'up':
      return 'up';
    case 'down':
      return 'down';
    case 'paused':
    case 'maintenance':
      return 'paused';
    default:
      // pending | validating | anything unexpected
      return 'unknown';
  }
}

/** Bind each registered service to its Better Stack monitor (by URL substring).
 *  Unmatched services render as 'unknown' so the grid is always complete. */
export function normalizeServices(
  monitors: RawMonitor[],
  services: MonitoredService[] = MONITORED_SERVICES
): ServiceStatus[] {
  return services.map((svc) => {
    const monitor = monitors.find((m) => m.url.includes(svc.matchUrl));
    return {
      key: svc.key,
      label: svc.label,
      dashboardUrl: svc.dashboardUrl,
      health: monitor ? toServiceHealth(monitor.status) : 'unknown',
      lastCheckedAt: monitor?.lastCheckedAt ?? null,
    };
  });
}

/** Active = not resolved. */
export function activeIncidents(incidents: RawIncident[]): IncidentSummary[] {
  return incidents
    .filter((i) => i.resolvedAt === null)
    .map((i) => ({ id: i.id, title: i.name, cause: i.cause, startedAt: i.startedAt, url: i.url }));
}

/** X online out of Y monitored. */
export function servicesOnline(services: ServiceStatus[]): { up: number; total: number } {
  return { up: services.filter((s) => s.health === 'up').length, total: services.length };
}
