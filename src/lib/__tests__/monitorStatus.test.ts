import { describe, expect, it } from 'vitest';
import {
  activeIncidents,
  normalizeServices,
  type RawIncident,
  type RawMonitor,
  servicesOnline,
  toServiceHealth,
} from '@/lib/monitorStatus';

const monitors: RawMonitor[] = [
  {
    id: '1',
    url: 'https://app.primkron.ro',
    name: 'App',
    status: 'up',
    lastCheckedAt: '2026-06-02T10:00:00Z',
  },
  {
    id: '2',
    url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health',
    name: 'API',
    status: 'down',
    lastCheckedAt: '2026-06-02T10:00:00Z',
  },
];

describe('toServiceHealth', () => {
  it('maps Better Stack statuses to 4-state health', () => {
    expect(toServiceHealth('up')).toBe('up');
    expect(toServiceHealth('down')).toBe('down');
    expect(toServiceHealth('paused')).toBe('paused');
    expect(toServiceHealth('maintenance')).toBe('paused');
    expect(toServiceHealth('pending')).toBe('unknown');
    expect(toServiceHealth('validating')).toBe('unknown');
  });
});

describe('normalizeServices', () => {
  it('binds monitors by URL substring and marks unmatched as unknown', () => {
    // Only the app monitor is supplied → supabase has no matching monitor and
    // must fall back to `unknown` (covers the unmatched path now that Documenso
    // — the former always-unmatched fixture service — is gone).
    const out = normalizeServices([monitors[0]]);
    expect(out.find((s) => s.key === 'app')?.health).toBe('up');
    expect(out.find((s) => s.key === 'supabase')?.health).toBe('unknown');
    expect(out).toHaveLength(2);
  });
});

describe('servicesOnline', () => {
  it('counts up services out of total', () => {
    expect(servicesOnline(normalizeServices(monitors))).toEqual({ up: 1, total: 2 });
  });
});

describe('activeIncidents', () => {
  it('keeps only unresolved incidents and maps to summaries', () => {
    const incidents: RawIncident[] = [
      {
        id: '9',
        name: 'API down',
        cause: 'Status 503',
        startedAt: '2026-06-02T09:00:00Z',
        resolvedAt: null,
        url: 'https://x',
      },
      {
        id: '8',
        name: 'Old',
        cause: null,
        startedAt: '2026-06-01T00:00:00Z',
        resolvedAt: '2026-06-01T01:00:00Z',
        url: null,
      },
    ];
    const out = activeIncidents(incidents);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: '9', title: 'API down', cause: 'Status 503' });
  });
});
