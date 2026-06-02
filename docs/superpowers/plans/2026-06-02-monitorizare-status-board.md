# Monitorizare Status Board — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an admin-only `Monitorizare` page that shows a live green/red status board for the production stack (powered by Better Stack) plus one-click deep-links to every external dashboard, with a compact "Stare sistem" card on the main admin dashboard.

**Architecture:** A thin Supabase edge function (`monitor-status`) holds the Better Stack API token server-side, fetches monitors + incidents, and returns a trimmed payload. A pure TS normalizer (`src/lib/monitorStatus.ts`) maps Better Stack monitors to a service registry (`src/lib/monitorLinks.ts`); a TanStack Query hook (`useMonitorStatus`) polls every 60s. The page renders native dots + deep-links and embeds the existing `AdminSystemStatus` internal probe. Fail-soft everywhere: upstream errors or an unset token never crash the page.

**Tech Stack:** React 18 + TS + Tailwind + shadcn/ui, TanStack Query v5, React Router v6, Supabase edge functions (Deno), Vitest, Playwright, Biome.

**Spec:** `docs/superpowers/specs/2026-06-02-monitorizare-status-board-design.md`

**Standing constraints (apply to every commit step):**
- Commit author MUST be overridden per-commit: `git -c user.email=stanoiloren20@gmail.com commit -m "..."`. Never touch git config.
- Run `mcp__gitnexus__detect_changes` before each commit. Impact analysis is **not** required here — all changes are additive new files + small cosmetic edits, no exported signature changes. Note in commits: `"skipped impact: additive new files + cosmetic copy, tsc + tests green"`.
- UI text Romanian. Biome only. Edge fn deploys live via `mcp__supabase__deploy_edge_function` (no `supabase db push`).
- Secrets only in `.env.local` + Supabase function secrets — never in the repo, markdown, or transcript.

---

## File structure

| File | Responsibility | Action |
|---|---|---|
| `src/lib/monitorLinks.ts` | Service + deep-link registry (single source of truth for labels/URLs/icons) | Create |
| `src/lib/__tests__/monitorLinks.test.ts` | Registry invariants | Create |
| `src/lib/monitorStatus.ts` | Pure normalizer: Better Stack payload → service grid + incidents | Create |
| `src/lib/__tests__/monitorStatus.test.ts` | Normalizer unit tests | Create |
| `supabase/functions/monitor-status/index.ts` | Server-side Better Stack fetch (token), trim, fail-soft | Create |
| `supabase/config.toml` | Register `monitor-status` (verify_jwt=true) | Modify |
| `src/hooks/useMonitorStatus.ts` | Polling hook → normalized view | Create |
| `src/hooks/__tests__/useMonitorStatus.test.tsx` | Hook test (mocked invoke) | Create |
| `src/pages/admin/AdminMonitorizare.tsx` | The Monitorizare page | Create |
| `src/components/admin/AdminSystemStatusCard.tsx` | Compact "Stare sistem" dashboard card | Create |
| `src/routes/AdminRoutes.tsx` | Lazy import + route | Modify |
| `src/components/layout/AdminSidebar.tsx` | Nav item in Operare group | Modify |
| `src/pages/admin/AdminDashboard.tsx` | Render the "Stare sistem" card | Modify |
| `src/components/admin/AdminSystemStatus.tsx` | Fix stale external-monitor copy (UptimeRobot→Better Stack, Grafana→deferred) | Modify |
| `tests/e2e/admin-monitorizare.spec.ts` | E2E: page renders + links | Create |
| `docs/infra/monitoring.md` | Document Better Stack cutover | Modify (Task 10) |

---

## Task 0: Operator prerequisite (no code — unblocks live data)

This does NOT block building. The page ships in a "Neconfigurat" fail-soft state until done.

- [ ] **Step 1:** Operator creates a free Better Stack account at https://betterstack.com and generates an Uptime API token (Team → API tokens).
- [ ] **Step 2:** Operator hands the token to the session. Store it in `.env.local` as `BETTERSTACK_API_TOKEN=...` and set it as a Supabase **function secret** (Dashboard → Edge Functions → Secrets, or `supabase secrets set BETTERSTACK_API_TOKEN=...`). Never commit it.

> Monitor creation + UptimeRobot cutover happen in Task 10 (after the code exists).

---

## Task 1: Service + deep-link registry

**Files:**
- Create: `src/lib/monitorLinks.ts`
- Test: `src/lib/__tests__/monitorLinks.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/monitorLinks.test.ts
import { describe, expect, it } from 'vitest';
import { DEEP_LINKS, MONITORED_SERVICES } from '@/lib/monitorLinks';

describe('monitorLinks registry', () => {
  it('every deep-link has a unique key and an https URL', () => {
    const keys = DEEP_LINKS.map((l) => `${l.group}:${l.key}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of DEEP_LINKS) {
      expect(l.url).toMatch(/^https:\/\//);
      expect(['operational', 'servicii']).toContain(l.group);
    }
  });

  it('has the 4 operational + 5 servicii deep-links', () => {
    expect(DEEP_LINKS.filter((l) => l.group === 'operational')).toHaveLength(4);
    expect(DEEP_LINKS.filter((l) => l.group === 'servicii')).toHaveLength(5);
  });

  it('every monitored service has a matchUrl and a dashboard URL', () => {
    expect(MONITORED_SERVICES.length).toBeGreaterThanOrEqual(3);
    for (const s of MONITORED_SERVICES) {
      expect(s.matchUrl.length).toBeGreaterThan(0);
      expect(s.dashboardUrl).toMatch(/^https:\/\//);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/monitorLinks.test.ts`
Expected: FAIL — cannot resolve `@/lib/monitorLinks`.

- [ ] **Step 3: Write the registry**

```ts
// src/lib/monitorLinks.ts
import {
  Cloud,
  CreditCard,
  Database,
  FileSignature,
  Gauge,
  Globe,
  type LucideIcon,
  Mail,
  Server,
  ShieldAlert,
  Triangle,
} from 'lucide-react';

export type MonitorGroup = 'operational' | 'servicii';

export interface DeepLink {
  key: string;
  label: string;
  url: string;
  icon: LucideIcon;
  group: MonitorGroup;
}

export interface MonitoredService {
  key: string;
  label: string;
  /** Substring matched against a Better Stack monitor's `url` to bind live status. */
  matchUrl: string;
  /** Where the "Deschide" button on the status row points. */
  dashboardUrl: string;
  icon: LucideIcon;
}

/** Services shown in the live status grid (each bound to a Better Stack monitor). */
export const MONITORED_SERVICES: MonitoredService[] = [
  {
    key: 'app',
    label: 'Aplicație (app.primkron.ro)',
    matchUrl: 'app.primkron.ro',
    dashboardUrl: 'https://vercel.com/dashboard',
    icon: Globe,
  },
  {
    key: 'supabase',
    label: 'API & bază de date (Supabase)',
    matchUrl: 'rlimecnytanppzmgbtlp.supabase.co',
    dashboardUrl: 'https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp',
    icon: Database,
  },
  {
    key: 'documenso',
    label: 'Semnături (Documenso)',
    matchUrl: 'semneaza.primkron.ro',
    dashboardUrl: 'https://semneaza.primkron.ro',
    icon: FileSignature,
  },
];

/** Deep-link buttons. `operational` = opened during an incident; `servicii` = occasional. */
export const DEEP_LINKS: DeepLink[] = [
  { key: 'betterstack', label: 'Better Stack', url: 'https://uptime.betterstack.com', icon: Gauge, group: 'operational' },
  { key: 'sentry', label: 'Sentry', url: 'https://primkron.sentry.io', icon: ShieldAlert, group: 'operational' },
  { key: 'supabase', label: 'Supabase', url: 'https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp', icon: Database, group: 'operational' },
  { key: 'vercel', label: 'Vercel', url: 'https://vercel.com/dashboard', icon: Triangle, group: 'operational' },
  { key: 'cloudflare', label: 'Cloudflare', url: 'https://dash.cloudflare.com', icon: Cloud, group: 'servicii' },
  { key: 'stripe', label: 'Stripe', url: 'https://dashboard.stripe.com', icon: CreditCard, group: 'servicii' },
  { key: 'resend', label: 'Resend', url: 'https://resend.com/home', icon: Mail, group: 'servicii' },
  { key: 'digitalocean', label: 'DigitalOcean', url: 'https://cloud.digitalocean.com', icon: Server, group: 'servicii' },
  { key: 'documenso', label: 'Documenso', url: 'https://semneaza.primkron.ro', icon: FileSignature, group: 'servicii' },
];
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/monitorLinks.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
mcp__gitnexus__detect_changes   # via tool, before commit
git add src/lib/monitorLinks.ts src/lib/__tests__/monitorLinks.test.ts
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): service + deep-link registry"
```

---

## Task 2: Status normalizer

**Files:**
- Create: `src/lib/monitorStatus.ts`
- Test: `src/lib/__tests__/monitorStatus.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/__tests__/monitorStatus.test.ts
import { describe, expect, it } from 'vitest';
import {
  activeIncidents,
  normalizeServices,
  servicesOnline,
  toServiceHealth,
  type RawIncident,
  type RawMonitor,
} from '@/lib/monitorStatus';

const monitors: RawMonitor[] = [
  { id: '1', url: 'https://app.primkron.ro', name: 'App', status: 'up', lastCheckedAt: '2026-06-02T10:00:00Z' },
  { id: '2', url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health', name: 'API', status: 'down', lastCheckedAt: '2026-06-02T10:00:00Z' },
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
    const out = normalizeServices(monitors);
    expect(out.find((s) => s.key === 'app')?.health).toBe('up');
    expect(out.find((s) => s.key === 'supabase')?.health).toBe('down');
    expect(out.find((s) => s.key === 'documenso')?.health).toBe('unknown');
    expect(out).toHaveLength(3);
  });
});

describe('servicesOnline', () => {
  it('counts up services out of total', () => {
    expect(servicesOnline(normalizeServices(monitors))).toEqual({ up: 1, total: 3 });
  });
});

describe('activeIncidents', () => {
  it('keeps only unresolved incidents and maps to summaries', () => {
    const incidents: RawIncident[] = [
      { id: '9', name: 'API down', cause: 'Status 503', status: 'Started', startedAt: '2026-06-02T09:00:00Z', resolvedAt: null, url: 'https://x' },
      { id: '8', name: 'Old', cause: null, status: 'Resolved', startedAt: '2026-06-01T00:00:00Z', resolvedAt: '2026-06-01T01:00:00Z', url: null },
    ];
    const out = activeIncidents(incidents);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: '9', title: 'API down', cause: 'Status 503' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/monitorStatus.test.ts`
Expected: FAIL — cannot resolve `@/lib/monitorStatus`.

- [ ] **Step 3: Write the normalizer**

```ts
// src/lib/monitorStatus.ts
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/monitorStatus.test.ts`
Expected: PASS (4 describe blocks).

- [ ] **Step 5: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/lib/monitorStatus.ts src/lib/__tests__/monitorStatus.test.ts
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): pure status normalizer + tests"
```

---

## Task 3: `monitor-status` edge function

**Files:**
- Create: `supabase/functions/monitor-status/index.ts`
- Modify: `supabase/config.toml` (append registration)

> Edge functions are Deno and live outside the Vitest/tsc suites. The normalizer (Task 2) is the unit-tested logic; this function is verified by a manual curl after deploy.

- [ ] **Step 1: Write the edge function**

```ts
// supabase/functions/monitor-status/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// Admin-facing aggregator: pulls Better Stack monitors + incidents server-side
// (token never reaches the browser), trims to non-sensitive fields, and returns
// a small payload the admin SPA normalizes. verify_jwt = true (any logged-in
// user) — the payload is aggregate infra up/down, the page is saas_admin-gated
// in the SPA, so a role lookup here would add a DB round-trip for no real gain.
// FAIL-SOFT: any upstream error or unset token → empty/configured flag, never a
// 5xx, so the Monitorizare page always renders (deep-links keep working).

const ALLOWED_ORIGINS = [
  'https://admin.primkron.ro',
  'http://admin.localhost:8080',
  'http://localhost:8080',
];

function corsHeaders(req: Request) {
  const origin = req.headers.get('Origin') || '';
  const allowed = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Cache-Control': 'no-store',
  };
}

const BS_BASE = 'https://uptime.betterstack.com';

interface BsMonitor {
  id: string | number;
  attributes?: {
    url?: string;
    pronounceable_name?: string;
    status?: string;
    last_checked_at?: string | null;
  };
}
interface BsIncident {
  id: string | number;
  attributes?: {
    name?: string;
    cause?: string | null;
    status?: string;
    started_at?: string | null;
    resolved_at?: string | null;
    url?: string | null;
  };
}

async function bsGet(path: string, token: string): Promise<{ data?: unknown[] }> {
  const res = await fetch(`${BS_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`betterstack_${res.status}`);
  return res.json();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }

  const headers = { ...corsHeaders(req), 'Content-Type': 'application/json' };
  const token = Deno.env.get('BETTERSTACK_API_TOKEN') ?? '';
  const now = new Date().toISOString();

  if (!token) {
    return new Response(
      JSON.stringify({ monitors: [], incidents: [], configured: false, fetchedAt: now }),
      { status: 200, headers }
    );
  }

  try {
    const [monitorsJson, incidentsJson] = await Promise.all([
      bsGet('/api/v2/monitors', token),
      bsGet('/api/v3/incidents', token),
    ]);

    const monitors = ((monitorsJson.data ?? []) as BsMonitor[]).map((m) => ({
      id: String(m.id),
      url: m.attributes?.url ?? '',
      name: m.attributes?.pronounceable_name ?? '',
      status: m.attributes?.status ?? 'pending',
      lastCheckedAt: m.attributes?.last_checked_at ?? null,
    }));

    const incidents = ((incidentsJson.data ?? []) as BsIncident[]).map((i) => ({
      id: String(i.id),
      name: i.attributes?.name ?? '',
      cause: i.attributes?.cause ?? null,
      status: i.attributes?.status ?? '',
      startedAt: i.attributes?.started_at ?? null,
      resolvedAt: i.attributes?.resolved_at ?? null,
      url: i.attributes?.url ?? null,
    }));

    return new Response(
      JSON.stringify({ monitors, incidents, configured: true, fetchedAt: now }),
      { status: 200, headers }
    );
  } catch (_err) {
    // Upstream hiccup → unknown state (configured=true, empty arrays), never 5xx.
    return new Response(
      JSON.stringify({ monitors: [], incidents: [], configured: true, fetchedAt: now }),
      { status: 200, headers }
    );
  }
});
```

- [ ] **Step 2: Register in config.toml**

Append to `supabase/config.toml`:

```toml
# Admin Better Stack aggregator. verify_jwt = true: only logged-in sessions hit
# it; the payload is aggregate infra status (non-sensitive), page is saas_admin-gated.
[functions.monitor-status]
verify_jwt = true
```

- [ ] **Step 3: Deploy live via Supabase MCP**

Use the tool `mcp__supabase__deploy_edge_function` with `name: "monitor-status"` and the file contents from Step 1. (New functions default to verify_jwt=true, which is what we want.)

- [ ] **Step 4: Verify the deployed function (fail-soft path, before token is set)**

Run (anon key from `.env.local` as `VITE_SUPABASE_PUBLISHABLE_KEY`):
```bash
source .env.local
curl -s -X POST "$VITE_SUPABASE_URL/functions/v1/monitor-status" \
  -H "Authorization: Bearer $VITE_SUPABASE_PUBLISHABLE_KEY" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" \
  -H "Content-Type: application/json" -d '{}'
```
Expected (token not yet set): `{"monitors":[],"incidents":[],"configured":false,"fetchedAt":"..."}` with HTTP 200.

- [ ] **Step 5: Commit**

```bash
mcp__gitnexus__detect_changes
git add supabase/functions/monitor-status/index.ts supabase/config.toml
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): monitor-status edge fn (Better Stack proxy, fail-soft)"
```

---

## Task 4: `useMonitorStatus` hook

**Files:**
- Create: `src/hooks/useMonitorStatus.ts`
- Test: `src/hooks/__tests__/useMonitorStatus.test.tsx`

- [ ] **Step 1: Write the failing test**

```tsx
// src/hooks/__tests__/useMonitorStatus.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { useMonitorStatus } from '../useMonitorStatus';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

describe('useMonitorStatus', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('normalizes monitors into the service grid + online count + active incidents', async () => {
    mockInvoke.mockResolvedValue({
      data: {
        monitors: [
          { id: '1', url: 'https://app.primkron.ro', name: 'App', status: 'up', lastCheckedAt: '2026-06-02T10:00:00Z' },
          { id: '2', url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health', name: 'API', status: 'down', lastCheckedAt: '2026-06-02T10:00:00Z' },
        ],
        incidents: [
          { id: '9', name: 'API down', cause: 'Status 503', status: 'Started', startedAt: '2026-06-02T09:00:00Z', resolvedAt: null, url: 'https://x' },
          { id: '8', name: 'Old', cause: null, status: 'Resolved', startedAt: '2026-06-01T00:00:00Z', resolvedAt: '2026-06-01T01:00:00Z', url: null },
        ],
        configured: true,
        fetchedAt: '2026-06-02T10:00:00Z',
      },
      error: null,
    });

    const { result } = renderHook(() => useMonitorStatus(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    const view = result.current.data!;
    expect(view.online).toEqual({ up: 1, total: 3 });
    expect(view.services.find((s) => s.key === 'supabase')?.health).toBe('down');
    expect(view.services.find((s) => s.key === 'documenso')?.health).toBe('unknown');
    expect(view.incidents).toHaveLength(1);
    expect(view.configured).toBe(true);
  });

  it('passes through configured:false when the token is unset', async () => {
    mockInvoke.mockResolvedValue({
      data: { monitors: [], incidents: [], configured: false, fetchedAt: '2026-06-02T10:00:00Z' },
      error: null,
    });
    const { result } = renderHook(() => useMonitorStatus(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.configured).toBe(false);
    expect(result.current.data!.online).toEqual({ up: 0, total: 3 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hooks/__tests__/useMonitorStatus.test.tsx`
Expected: FAIL — cannot resolve `../useMonitorStatus`.

- [ ] **Step 3: Write the hook**

```ts
// src/hooks/useMonitorStatus.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  activeIncidents,
  type IncidentSummary,
  type MonitorStatusPayload,
  normalizeServices,
  type ServiceStatus,
  servicesOnline,
} from '@/lib/monitorStatus';

export interface MonitorStatusView {
  services: ServiceStatus[];
  incidents: IncidentSummary[];
  online: { up: number; total: number };
  configured: boolean;
  fetchedAt: string;
}

const EMPTY: MonitorStatusPayload = { monitors: [], incidents: [], configured: false, fetchedAt: '' };

async function fetchMonitorStatus(): Promise<MonitorStatusView> {
  const { data, error } = await supabase.functions.invoke<MonitorStatusPayload>('monitor-status', {
    body: {},
  });
  if (error) throw error;
  const payload = data ?? EMPTY;
  const services = normalizeServices(payload.monitors);
  return {
    services,
    incidents: activeIncidents(payload.incidents),
    online: servicesOnline(services),
    configured: payload.configured,
    fetchedAt: payload.fetchedAt,
  };
}

export function useMonitorStatus() {
  return useQuery({
    queryKey: ['admin', 'monitor-status'],
    queryFn: fetchMonitorStatus,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    staleTime: 30_000,
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hooks/__tests__/useMonitorStatus.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/hooks/useMonitorStatus.ts src/hooks/__tests__/useMonitorStatus.test.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): useMonitorStatus polling hook + test"
```

---

## Task 5: `AdminMonitorizare` page

**Files:**
- Create: `src/pages/admin/AdminMonitorizare.tsx`

(No unit test — covered by Playwright in Task 9.)

- [ ] **Step 1: Write the page**

```tsx
// src/pages/admin/AdminMonitorizare.tsx
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, XCircle } from 'lucide-react';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminStateBlock } from '@/components/admin/AdminStateBlock';
import { AdminSystemStatus } from '@/components/admin/AdminSystemStatus';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useMonitorStatus } from '@/hooks/useMonitorStatus';
import { DEEP_LINKS, type MonitorGroup } from '@/lib/monitorLinks';
import type { ServiceHealth } from '@/lib/monitorStatus';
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
                    <Button variant="ghost" size="sm" className="h-8" asChild>
                      <a href={s.dashboardUrl} target="_blank" rel="noopener noreferrer">
                        Deschide
                        <ExternalLink className="h-3 w-3 ml-1.5 opacity-50" />
                      </a>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!isLoading && data?.configured === false && (
            <p className="text-[11px] text-muted-foreground mt-3">
              Better Stack nu e configurat încă — setează secretul BETTERSTACK_API_TOKEN.
              Link-urile de mai jos funcționează deja.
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
                    Început {formatDistanceToNow(new Date(i.startedAt), { locale: ro, addSuffix: true })}
                  </span>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="text-base">Dashboard-uri externe</CardTitle>
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          <GroupLinks group="operational" title="Operațional" />
          <GroupLinks group="servicii" title="Servicii" />
        </CardContent>
      </Card>

      <AdminSystemStatus />
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 3: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/pages/admin/AdminMonitorizare.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): AdminMonitorizare page (grid + incidents + deep-links)"
```

---

## Task 6: Route + nav item

**Files:**
- Modify: `src/routes/AdminRoutes.tsx`
- Modify: `src/components/layout/AdminSidebar.tsx`

- [ ] **Step 1: Add the lazy import** in `src/routes/AdminRoutes.tsx`, immediately after line 16 (`const AdminSupportDetail = ...`):

```tsx
const AdminMonitorizare = lazy(() => import('@/pages/admin/AdminMonitorizare'));
```

- [ ] **Step 2: Add the route** in the same file, immediately after the support detail route (`<Route path="/administrare/suport/:id" element={<AdminSupportDetail />} />`):

```tsx
<Route path="/administrare/monitorizare" element={<AdminMonitorizare />} />
```

- [ ] **Step 3: Add the nav item** in `src/components/layout/AdminSidebar.tsx`. Add `Activity` to the lucide-react import (line 1-14 block), then insert into `opsItems` (currently lines 57-61), right after the `Suport` entry:

```tsx
const opsItems: AdminNavItem[] = [
  { title: 'Suport', url: '/administrare/suport', icon: LifeBuoy },
  { title: 'Monitorizare', url: '/administrare/monitorizare', icon: Activity },
  { title: 'Audit Log', url: '/administrare/jurnal-audit', icon: ScrollText },
  { title: 'Setări', url: '/administrare/setari', icon: Cog },
];
```

- [ ] **Step 4: Typecheck + manual nav check**

Run: `npm run typecheck`
Expected: zero errors. Dev server: clicking "Monitorizare" in the Operare group loads the page.

- [ ] **Step 5: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/routes/AdminRoutes.tsx src/components/layout/AdminSidebar.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): route + Operare nav item"
```

---

## Task 7: "Stare sistem" card on the dashboard

**Files:**
- Create: `src/components/admin/AdminSystemStatusCard.tsx`
- Modify: `src/pages/admin/AdminDashboard.tsx`

- [ ] **Step 1: Write the card component**

```tsx
// src/components/admin/AdminSystemStatusCard.tsx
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
```

- [ ] **Step 2: Render it in `AdminDashboard.tsx`.** Add the import after line 10 (`import { AdminSystemStatus } ...`):

```tsx
import { AdminSystemStatusCard } from '@/components/admin/AdminSystemStatusCard';
```

Then render it between the operational-snapshot block and the `<Tabs>` — insert immediately after the closing `)}` of the `isLoading ? ... : ...` block (after line 85, before `<Tabs ...>`):

```tsx
      <AdminSystemStatusCard />
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/components/admin/AdminSystemStatusCard.tsx src/pages/admin/AdminDashboard.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "feat(monitorizare): Stare sistem card on admin dashboard"
```

---

## Task 8: Fix stale external-monitor copy in `AdminSystemStatus`

The hardcoded "Monitorizare externă" card claims UptimeRobot + Grafana are active. After this feature, UptimeRobot is replaced by Better Stack and Grafana is deferred. Make the copy truthful.

**Files:**
- Modify: `src/components/admin/AdminSystemStatus.tsx` (the two lower `ExternalRow`s, lines ~153-164)

- [ ] **Step 1: Replace the UptimeRobot row** (currently `title="Uptime extern"`, `note="Activ — UptimeRobot ..."`, `health="ok"`):

```tsx
          <ExternalRow
            icon={Gauge}
            title="Uptime extern — Better Stack"
            note="Activ — Better Stack verifică app, API/DB (/health) și semnături la 3 min, cu alertă pe email."
            health="ok"
          />
```

- [ ] **Step 2: Replace the Grafana row** (currently `health="ok"` / "Activ") with a deferred/recommended state:

```tsx
          <ExternalRow
            icon={Activity}
            title="Grafana — metrici detaliate"
            note="Opțional — Grafana Cloud pentru metrici DB (CPU, conexiuni, IO, WAL). Neconfigurat încă."
            health="degraded"
          />
```

(`health="degraded"` makes the badge render "Recomandat" via the existing ExternalRow logic. `Gauge` and `Activity` are already imported in this file.)

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: zero errors.

- [ ] **Step 4: Commit**

```bash
mcp__gitnexus__detect_changes
git add src/components/admin/AdminSystemStatus.tsx
git -c user.email=stanoiloren20@gmail.com commit -m "fix(monitorizare): truthful external-monitor copy (Better Stack; Grafana deferred)"
```

---

## Task 9: Playwright E2E

**Files:**
- Create: `tests/e2e/admin-monitorizare.spec.ts`

- [ ] **Step 1: Write the spec** (mirrors `tests/e2e/admin-dashboard.spec.ts` auth pattern + `./helpers`):

```ts
// tests/e2e/admin-monitorizare.spec.ts
/**
 * E2E — admin Monitorizare page. Asserts the page renders the status grid +
 * deep-link rows with zero fatal console errors, and that the dashboard
 * "Stare sistem" card links through. Gated on TEST_ADMIN_* (falls back to
 * TEST_PLATINUM_* where Platinum is promoted to saas_admin).
 */
import { expect, test } from '@playwright/test';
import { assertNoFatalErrors, BASE, collectErrors } from './helpers';

const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL ?? process.env.TEST_PLATINUM_EMAIL;
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD ?? process.env.TEST_PLATINUM_PASSWORD;

async function loginAsAdmin(page: import('@playwright/test').Page) {
  await page.goto(BASE);
  await page.waitForLoadState('networkidle');
  await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN_EMAIL!);
  await page.getByRole('textbox', { name: 'Parolă' }).fill(ADMIN_PASSWORD!);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await page.waitForURL(/\/(?!login)/);
}

test.describe('Admin Monitorizare', () => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'TEST_ADMIN credentials missing');

  test('page renders status grid + deep-links without fatal console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare/monitorizare`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
    await expect(page.getByText('Servicii monitorizate')).toBeVisible();
    await expect(page.getByText('Dashboard-uri externe')).toBeVisible();
    await expect(page.getByRole('link', { name: /Sentry/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Better Stack/ })).toBeVisible();

    assertNoFatalErrors(errors);
  });

  test('dashboard "Stare sistem" card links to Monitorizare', async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto(`${BASE}/administrare`);
    await page.waitForLoadState('networkidle');
    await page.getByText('Stare sistem').click();
    await page.waitForURL(/\/administrare\/monitorizare/);
    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
  });
});
```

- [ ] **Step 2: Run the spec**

Run: `npx playwright test tests/e2e/admin-monitorizare.spec.ts`
Expected: PASS (or SKIPPED if TEST_ADMIN/TEST_PLATINUM creds are absent — then run manually in the browser).

- [ ] **Step 3: Commit**

```bash
mcp__gitnexus__detect_changes
git add tests/e2e/admin-monitorizare.spec.ts
git -c user.email=stanoiloren20@gmail.com commit -m "test(monitorizare): e2e page render + dashboard card link"
```

---

## Task 10: Better Stack monitors + cutover (requires Task 0 token)

**Files:**
- Modify: `docs/infra/monitoring.md`

- [ ] **Step 1: Create the 3 monitors via the Better Stack API** (token from `.env.local`):

```bash
source .env.local
for spec in \
  '{"monitor_type":"status","url":"https://app.primkron.ro","pronounceable_name":"App Primkron","check_frequency":180,"email":true}' \
  '{"monitor_type":"status","url":"https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health","pronounceable_name":"Supabase API/DB","check_frequency":180,"email":true}' \
  '{"monitor_type":"status","url":"https://semneaza.primkron.ro/api/health","pronounceable_name":"Documenso","check_frequency":180,"email":true}'; do
  curl -s -X POST https://uptime.betterstack.com/api/v2/monitors \
    -H "Authorization: Bearer $BETTERSTACK_API_TOKEN" \
    -H "Content-Type: application/json" -d "$spec"; echo
done
```
Do NOT create a monitor for `admin.primkron.ro` (Cloudflare Access returns false "down"/challenge signals).

- [ ] **Step 2: Confirm the live edge fn now returns real data**

```bash
source .env.local
curl -s -X POST "$VITE_SUPABASE_URL/functions/v1/monitor-status" \
  -H "Authorization: Bearer $VITE_SUPABASE_PUBLISHABLE_KEY" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" \
  -H "Content-Type: application/json" -d '{}' | head -c 800
```
Expected: `"configured":true` and a populated `monitors` array.

- [ ] **Step 3: Decommission UptimeRobot** — pause/delete the 3 UptimeRobot monitors (app, health, semneaza) in the UptimeRobot dashboard. This resolves the free-tier commercial-use ToS issue.

- [ ] **Step 4: Update `docs/infra/monitoring.md`** — replace the UptimeRobot section with Better Stack (3 monitors, status page, alert config), and mark Grafana Cloud as deferred/optional. Commit:

```bash
git add docs/infra/monitoring.md
git -c user.email=stanoiloren20@gmail.com commit -m "docs(infra): Better Stack monitoring cutover; Grafana deferred"
```

---

## Task 11: Full verification

- [ ] **Step 1: Typecheck** — `npm run typecheck` → zero errors.
- [ ] **Step 2: Unit tests** — `npx vitest run` → all green; quote the summary line.
- [ ] **Step 3: Biome** — `npx biome check src/lib/monitorLinks.ts src/lib/monitorStatus.ts src/hooks/useMonitorStatus.ts src/pages/admin/AdminMonitorizare.tsx src/components/admin/AdminSystemStatusCard.tsx` → clean (or `--write` then re-check).
- [ ] **Step 4: Playwright** — `npx playwright test tests/e2e/admin-monitorizare.spec.ts` → green (or manual browser pass if creds absent).
- [ ] **Step 5: Browser verify (Brave DevTools MCP)** — open `http://admin.localhost:8080/administrare/monitorizare`: status grid renders 3 rows, both deep-link rows render, "Stare sistem" card on `/administrare` links through, **zero console errors**.
- [ ] **Step 6:** `mcp__gitnexus__detect_changes` → confirms expected scope (new files + 4 small edits).

---

## Self-review notes (author checklist — already run)

- **Spec coverage:** live board (Tasks 3-5), deep-links (Task 1, 5), native render not iframe (Task 3 edge fn + Task 4 hook), Stare sistem card (Task 7), Better Stack source + cutover (Tasks 0, 10), fail-soft (Task 3), Romanian UI (Tasks 5, 7, 8), tests (Tasks 1, 2, 4, 9). All spec sections map to a task.
- **Type consistency:** `RawMonitor`/`RawIncident`/`MonitorStatusPayload` defined in Task 2 are reused verbatim by the edge fn (Task 3 trims to the same field names) and the hook (Task 4). `ServiceHealth`/`ServiceStatus`/`IncidentSummary` flow Task 2 → 4 → 5. `MonitorGroup` from Task 1 used in Task 5.
- **No placeholders:** every code step shows complete code; every run step shows the command + expected output.
