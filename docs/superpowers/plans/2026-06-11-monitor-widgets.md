# Monitor Widgets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the owner-only "Dashboard-uri externe" link rows with native live-data widget cards (Vercel deploy, Sentry errors, Resend emails) + uptime % / response-time enrichment on the Better Stack status grid, all fed by a new fail-soft `monitor-widgets` edge fn.

**Architecture:** New Supabase edge fn `monitor-widgets` (verify_jwt:true) holds VERCEL_TOKEN / SENTRY_AUTH_TOKEN / RESEND_API_KEY / BETTERSTACK_API_TOKEN as function secrets, queries the 4 APIs in parallel with per-provider try/catch→null, aggregates/trims server-side, always returns HTTP 200. Client: `useMonitorWidgets` hook (5-min poll, enabled only for the owner) + presentational `MonitorWidgets` component + `bindUptime` enrichment of the existing status grid.

**Tech Stack:** React 18 + TS + Tailwind + shadcn/ui, TanStack Query v5, Supabase edge functions (Deno), Vitest, Playwright, Biome.

**Spec:** `docs/superpowers/specs/2026-06-11-monitor-widgets-design.md`

**Standing constraints (every commit step):**
- Commit author override per-commit: `git -c user.email=stanoiloren20@gmail.com commit -m "..."`. Never touch git config, never `--no-verify`.
- `mcp__gitnexus__detect_changes` before each commit (controller does it). All changes additive or page-internal — no exported-signature changes → impact analysis skipped, note in commits.
- UI text Romanian. Biome only. `npm run typecheck` (never `npx tsc`).
- Secrets only in `.env.local` + Supabase function secrets. **Supabase MCP is disconnected** → deploy + secrets via Management API curl (`SUPABASE_ACCESS_TOKEN`), per CLAUDE.md fallback.

---

## File structure

| File | Responsibility | Action |
|---|---|---|
| `src/lib/monitorWidgets.ts` | Payload types + `bindUptime` + `EMPTY_WIDGETS` | Create |
| `src/lib/__tests__/monitorWidgets.test.ts` | bindUptime unit tests | Create |
| `supabase/functions/monitor-widgets/index.ts` | 4-provider aggregator, fail-soft | Create |
| `supabase/config.toml` | Register `monitor-widgets` | Modify (append) |
| `src/hooks/useMonitorWidgets.ts` | 5-min polling hook, `enabled` param | Create |
| `src/hooks/__tests__/useMonitorWidgets.test.tsx` | Hook tests (mocked invoke) | Create |
| `src/components/admin/MonitorWidgets.tsx` | Presentational widgets section + "Alte console" | Create |
| `src/components/admin/__tests__/MonitorWidgets.test.tsx` | Owner-view component test | Create |
| `src/pages/admin/AdminMonitorizare.tsx` | Wire hook + uptime enrichment + replace links card | Modify |
| `tests/e2e/admin-monitorizare.spec.ts` | FIX non-owner assertions (currently asserts owner-only UI → fails on CI) | Modify |

---

## Task 1: Types + `bindUptime`

**Files:** Create `src/lib/monitorWidgets.ts`; Test `src/lib/__tests__/monitorWidgets.test.ts`

- [ ] **Step 1: failing test**

```ts
// src/lib/__tests__/monitorWidgets.test.ts
import { describe, expect, it } from 'vitest';
import { bindUptime, EMPTY_WIDGETS, type UptimeEntry } from '@/lib/monitorWidgets';

const uptime: UptimeEntry[] = [
  { url: 'https://app.primkron.ro', availability: 99.98, lastResponseMs: 231 },
  {
    url: 'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health',
    availability: 100,
    lastResponseMs: 89,
  },
];

describe('bindUptime', () => {
  it('maps Better Stack monitor URLs onto service keys', () => {
    const out = bindUptime(uptime);
    expect(out.app).toEqual({ availability: 99.98, lastResponseMs: 231 });
    expect(out.supabase).toEqual({ availability: 100, lastResponseMs: 89 });
  });

  it('omits services without a matching monitor', () => {
    expect(bindUptime(uptime).documenso).toBeUndefined();
    expect(bindUptime([])).toEqual({});
  });
});

describe('EMPTY_WIDGETS', () => {
  it('is fully unconfigured and empty', () => {
    expect(EMPTY_WIDGETS.vercel).toBeNull();
    expect(EMPTY_WIDGETS.uptime).toEqual([]);
    expect(EMPTY_WIDGETS.configured).toEqual({
      vercel: false,
      sentry: false,
      resend: false,
      betterstack: false,
    });
  });
});
```

- [ ] **Step 2:** `npx vitest run src/lib/__tests__/monitorWidgets.test.ts` → FAIL (module not found).

- [ ] **Step 3: implementation**

```ts
// src/lib/monitorWidgets.ts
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
```

- [ ] **Step 4:** vitest run → PASS (3 tests). `npm run typecheck` → 0 errors. Biome `--write` + check clean.
- [ ] **Step 5: commit** — `feat(monitorizare): widget payload types + bindUptime`

---

## Task 2: `monitor-widgets` edge function

**Files:** Create `supabase/functions/monitor-widgets/index.ts`; Modify `supabase/config.toml` (append). Deno file — NOT in tsc/vitest scope; deploy is the controller's job.

- [ ] **Step 1: write the function**

```ts
// supabase/functions/monitor-widgets/index.ts
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// Owner-facing widgets aggregator: Vercel (latest prod deploy), Sentry (errors
// 24h + top issues), Resend (7-day email aggregates) and Better Stack 30-day
// SLA — all fetched server-side so tokens never reach the browser. Aggregation
// and trimming happen HERE (Resend: counts + one subject, never the raw list).
// verify_jwt = true; the SPA section is additionally owner-gated. FAIL-SOFT per
// provider: missing token → null + configured.X=false; upstream error → null
// with configured.X=true. The response is ALWAYS HTTP 200.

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

async function getJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    await res.text().catch(() => {});
    throw new Error(`upstream_${res.status}`);
  }
  return res.json();
}

async function fetchVercel(token: string) {
  const d = (await getJson(
    'https://api.vercel.com/v6/deployments?app=primkron-crm&target=production&limit=1',
    { Authorization: `Bearer ${token}` }
  )) as {
    deployments?: Array<{
      state?: string;
      readyState?: string;
      created?: number;
      meta?: Record<string, string>;
    }>;
  };
  const dep = d.deployments?.[0];
  if (!dep) return null;
  return {
    state: dep.readyState ?? dep.state ?? 'UNKNOWN',
    commitMessage: dep.meta?.githubCommitMessage ?? '',
    commitSha: (dep.meta?.githubCommitSha ?? '').slice(0, 7),
    createdAt: dep.created ? new Date(dep.created).toISOString() : null,
  };
}

async function fetchSentry(token: string) {
  // DE region default (org loads js-de.sentry-cdn.com); both overridable via secrets.
  const base = Deno.env.get('SENTRY_BASE') ?? 'https://de.sentry.io';
  const org = Deno.env.get('SENTRY_ORG') ?? 'primkron';
  const auth = { Authorization: `Bearer ${token}` };

  let errors24h: number | null = null;
  try {
    const stats = (await getJson(
      `${base}/api/0/organizations/${org}/stats_v2/?category=error&statsPeriod=24h&field=sum(quantity)&interval=1d`,
      auth
    )) as { groups?: Array<{ totals?: Record<string, number> }> };
    errors24h = stats.groups?.[0]?.totals?.['sum(quantity)'] ?? 0;
  } catch (_err) {
    // stats scope/shape may differ per org — top issues below can still work
  }

  const issues = (await getJson(
    `${base}/api/0/organizations/${org}/issues/?statsPeriod=24h&query=is:unresolved&sort=freq&limit=3`,
    auth
  )) as Array<{ title?: string; count?: string | number; permalink?: string }>;

  return {
    errors24h,
    topIssues: (Array.isArray(issues) ? issues : []).map((i) => ({
      title: i.title ?? '',
      count: Number(i.count ?? 0),
      permalink: i.permalink ?? null,
    })),
  };
}

async function fetchResend(token: string) {
  const d = (await getJson('https://api.resend.com/emails?limit=100', {
    Authorization: `Bearer ${token}`,
  })) as { data?: Array<{ created_at?: string; last_event?: string; subject?: string }> };
  const emails = d.data ?? [];
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = emails.filter((e) => {
    const t = e.created_at ? Date.parse(e.created_at) : Number.NaN;
    return Number.isFinite(t) && t >= weekAgo;
  });
  return {
    sent7d: recent.length,
    bounced7d: recent.filter((e) => e.last_event === 'bounced').length,
    lastSubject: emails[0]?.subject ?? null,
    lastAt: emails[0]?.created_at ?? null,
  };
}

async function fetchUptime(token: string) {
  const auth = { Authorization: `Bearer ${token}` };
  const list = (await getJson('https://uptime.betterstack.com/api/v2/monitors', auth)) as {
    data?: Array<{ id: string | number; attributes?: { url?: string } }>;
  };
  const monitors = list.data ?? [];
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  const fmt = (x: Date) => x.toISOString().slice(0, 10);

  return Promise.all(
    monitors.map(async (m) => {
      const url = m.attributes?.url ?? '';
      let availability: number | null = null;
      let lastResponseMs: number | null = null;
      try {
        const sla = (await getJson(
          `https://uptime.betterstack.com/api/v2/monitors/${m.id}/sla?from=${fmt(from)}&to=${fmt(to)}`,
          auth
        )) as { data?: { attributes?: { availability?: number } } };
        availability = sla.data?.attributes?.availability ?? null;
      } catch (_err) {
        // keep null
      }
      try {
        const rt = (await getJson(
          `https://uptime.betterstack.com/api/v2/monitors/${m.id}/response-times`,
          auth
        )) as {
          data?: {
            attributes?: {
              regions?: Array<{
                region?: string;
                response_times?: Array<{ response_time?: number }>;
              }>;
            };
          };
        };
        const regions = rt.data?.attributes?.regions ?? [];
        const eu = regions.find((r) => r.region === 'eu') ?? regions[0];
        const last = eu?.response_times?.at(-1)?.response_time;
        lastResponseMs = typeof last === 'number' ? Math.round(last * 1000) : null;
      } catch (_err) {
        // keep null
      }
      return { url, availability, lastResponseMs };
    })
  );
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  const headers = { ...corsHeaders(req), 'Content-Type': 'application/json' };

  const vercelToken = Deno.env.get('VERCEL_TOKEN') ?? '';
  const sentryToken = Deno.env.get('SENTRY_AUTH_TOKEN') ?? '';
  const resendToken = Deno.env.get('RESEND_API_KEY') ?? '';
  const bsToken = Deno.env.get('BETTERSTACK_API_TOKEN') ?? '';

  const soft = <T>(p: Promise<T>): Promise<T | null> => p.catch(() => null);

  const [vercel, sentry, resend, uptime] = await Promise.all([
    vercelToken ? soft(fetchVercel(vercelToken)) : Promise.resolve(null),
    sentryToken ? soft(fetchSentry(sentryToken)) : Promise.resolve(null),
    resendToken ? soft(fetchResend(resendToken)) : Promise.resolve(null),
    bsToken ? soft(fetchUptime(bsToken)) : Promise.resolve(null),
  ]);

  return new Response(
    JSON.stringify({
      vercel,
      sentry,
      resend,
      uptime: uptime ?? [],
      configured: {
        vercel: !!vercelToken,
        sentry: !!sentryToken,
        resend: !!resendToken,
        betterstack: !!bsToken,
      },
      fetchedAt: new Date().toISOString(),
    }),
    { status: 200, headers }
  );
});
```

- [ ] **Step 2: append to `supabase/config.toml`** (read first; add at end):

```toml

# Owner widgets aggregator (Vercel deploy, Sentry errors, Resend, Better Stack SLA).
# verify_jwt = true; the SPA section is owner-gated; per-provider fail-soft.
[functions.monitor-widgets]
verify_jwt = true
```

- [ ] **Step 3: commit** — `feat(monitorizare): monitor-widgets edge fn (4-provider aggregator, fail-soft)`

- [ ] **Step 4 (CONTROLLER): secrets + deploy via Management API** (MCP down):

```bash
source .env.local
# secrets (idempotent upsert)
curl -s -o /dev/null -w "%{http_code}\n" -X POST \
  "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/secrets" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d "[{\"name\":\"VERCEL_TOKEN\",\"value\":\"$VERCEL_TOKEN\"},{\"name\":\"RESEND_API_KEY\",\"value\":\"$RESEND_API_KEY\"}]"
# deploy (multipart: metadata + file)
curl -s -X POST \
  "https://api.supabase.com/v1/projects/rlimecnytanppzmgbtlp/functions/deploy?slug=monitor-widgets" \
  -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" \
  -F 'metadata={"entrypoint_path":"index.ts","name":"monitor-widgets","verify_jwt":true};type=application/json' \
  -F 'file=@supabase/functions/monitor-widgets/index.ts;type=application/typescript'
```
Expected: secrets → 201; deploy → JSON with `"slug":"monitor-widgets"`,`"status":"ACTIVE"`. If the multipart shape errors, read the error body and adjust (`file` part name / metadata schema), don't ask the user.

- [ ] **Step 5 (CONTROLLER): curl-verify**

```bash
source .env.local
curl -s -X POST "$VITE_SUPABASE_URL/functions/v1/monitor-widgets" \
  -H "Authorization: Bearer $VITE_SUPABASE_PUBLISHABLE_KEY" -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" \
  -H "Content-Type: application/json" -d '{}'
```
Expected: HTTP 200; `vercel.state="READY"`, `resend.sent7d` ≥ 0, `uptime` has 3 entries with `availability:100`, `sentry:null`, `configured:{vercel:true,sentry:false,resend:true,betterstack:true}`.

---

## Task 3: `useMonitorWidgets` hook

**Files:** Create `src/hooks/useMonitorWidgets.ts`; Test `src/hooks/__tests__/useMonitorWidgets.test.tsx`

- [ ] **Step 1: failing test**

```tsx
// src/hooks/__tests__/useMonitorWidgets.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));

import { useMonitorWidgets } from '../useMonitorWidgets';

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

const PAYLOAD = {
  vercel: { state: 'READY', commitMessage: 'feat: x', commitSha: 'abc1234', createdAt: '2026-06-11T10:00:00Z' },
  sentry: null,
  resend: { sent7d: 4, bounced7d: 1, lastSubject: 'Salut', lastAt: '2026-06-10 09:00:00+00' },
  uptime: [{ url: 'https://app.primkron.ro', availability: 100, lastResponseMs: 230 }],
  configured: { vercel: true, sentry: false, resend: true, betterstack: true },
  fetchedAt: '2026-06-11T10:00:00Z',
};

describe('useMonitorWidgets', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('returns the payload as-is', async () => {
    mockInvoke.mockResolvedValue({ data: PAYLOAD, error: null });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.vercel?.state).toBe('READY');
    expect(result.current.data?.configured.sentry).toBe(false);
  });

  it('falls back to EMPTY_WIDGETS on null data', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.uptime).toEqual([]);
    expect(result.current.data?.configured.vercel).toBe(false);
  });

  it('does not fetch when disabled (non-owner)', async () => {
    const { result } = renderHook(() => useMonitorWidgets(false), { wrapper: wrap() });
    await new Promise((r) => setTimeout(r, 50));
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('surfaces invoke errors as query errors', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('network_error') });
    const { result } = renderHook(() => useMonitorWidgets(), { wrapper: wrap() });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
```

- [ ] **Step 2:** run → FAIL (module not found).

- [ ] **Step 3: implementation**

```ts
// src/hooks/useMonitorWidgets.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { EMPTY_WIDGETS, type MonitorWidgetsPayload } from '@/lib/monitorWidgets';

async function fetchMonitorWidgets(): Promise<MonitorWidgetsPayload> {
  const { data, error } = await supabase.functions.invoke<MonitorWidgetsPayload>(
    'monitor-widgets',
    { body: {} }
  );
  if (error) throw error;
  return data ?? EMPTY_WIDGETS;
}

/** Widget data changes slowly (deploys, daily error counts) → 5-min cadence,
 *  decoupled from the 60s status poll. `enabled=false` for non-owners so the
 *  fn isn't even called for accounts that can't see the section. */
export function useMonitorWidgets(enabled = true) {
  return useQuery({
    queryKey: ['admin', 'monitor-widgets'],
    queryFn: fetchMonitorWidgets,
    enabled,
    refetchInterval: 300_000,
    refetchOnWindowFocus: false,
    staleTime: 240_000,
  });
}
```

- [ ] **Step 4:** vitest run → PASS (4 tests). typecheck 0 errors. Biome clean.
- [ ] **Step 5: commit** — `feat(monitorizare): useMonitorWidgets hook (5-min poll, owner-only enabled)`

---

## Task 4: `MonitorWidgets` component

**Files:** Create `src/components/admin/MonitorWidgets.tsx`; Test `src/components/admin/__tests__/MonitorWidgets.test.tsx`

- [ ] **Step 1: write the component**

```tsx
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
  return Number.isNaN(t.getTime())
    ? null
    : formatDistanceToNow(t, { locale: ro, addSuffix: true });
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
                <span className="text-xs font-normal text-muted-foreground">
                  evenimente în 24h
                </span>
              </p>
              {data.sentry.topIssues.length > 0 ? (
                <ul className="space-y-0.5">
                  {data.sentry.topIssues.map((i) => (
                    <li key={i.title} className="text-xs text-muted-foreground truncate">
                      {i.title} · {i.count}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted-foreground">Nicio eroare nerezolvată. 🎉</p>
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
              <Button key={`${l.group}:${l.key}`} variant="outline" size="sm" className="h-8" asChild>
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
```

- [ ] **Step 2: component test (the owner view — no live account can show it, so this is the render proof)**

```tsx
// src/components/admin/__tests__/MonitorWidgets.test.tsx
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MonitorWidgets } from '../MonitorWidgets';
import { EMPTY_WIDGETS, type MonitorWidgetsPayload } from '@/lib/monitorWidgets';

const FULL: MonitorWidgetsPayload = {
  vercel: {
    state: 'READY',
    commitMessage: 'feat(monitorizare): widgets',
    commitSha: 'abc1234',
    createdAt: new Date(Date.now() - 60_000).toISOString(),
  },
  sentry: {
    errors24h: 12,
    topIssues: [{ title: 'TypeError: x is null', count: 7, permalink: null }],
  },
  resend: { sent7d: 4, bounced7d: 1, lastSubject: 'Bun venit', lastAt: new Date().toISOString() },
  uptime: [],
  configured: { vercel: true, sentry: true, resend: true, betterstack: true },
  fetchedAt: new Date().toISOString(),
};

describe('MonitorWidgets', () => {
  it('renders live data for all three widgets', () => {
    render(<MonitorWidgets data={FULL} />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText(/feat\(monitorizare\): widgets/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText(/TypeError: x is null/)).toBeInTheDocument();
    expect(screen.getByText(/1 bounce/)).toBeInTheDocument();
  });

  it('shows Neconfigurat for missing tokens and Indisponibil for upstream failures', () => {
    render(
      <MonitorWidgets
        data={{
          ...EMPTY_WIDGETS,
          configured: { vercel: true, sentry: false, resend: false, betterstack: false },
        }}
      />
    );
    expect(screen.getByText('Indisponibil momentan.')).toBeInTheDocument();
    expect(screen.getAllByText('Neconfigurat — lipsește tokenul API.')).toHaveLength(2);
  });

  it('"Alte console" excludes widgetized services but keeps the rest', () => {
    render(<MonitorWidgets data={EMPTY_WIDGETS} />);
    const console = screen.getByText('Alte console').closest('div')?.parentElement;
    expect(screen.getByRole('link', { name: /Cloudflare/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Better Stack/ })).toBeInTheDocument();
    // widget cards have their own "Deschide" links; the console row must not repeat them
    expect(screen.queryByRole('link', { name: /^Vercel/ })).not.toBeInTheDocument();
    expect(console).toBeTruthy();
  });
});
```

- [ ] **Step 3:** vitest run on the new test → PASS (3 tests). typecheck 0 errors. Biome clean.
- [ ] **Step 4: commit** — `feat(monitorizare): MonitorWidgets live cards + Alte console`

---

## Task 5: Page integration + uptime enrichment

**Files:** Modify `src/pages/admin/AdminMonitorizare.tsx`

- [ ] **Step 1: imports** — add:

```tsx
import { MonitorWidgets } from '@/components/admin/MonitorWidgets';
import { useMonitorWidgets } from '@/hooks/useMonitorWidgets';
import { bindUptime, EMPTY_WIDGETS } from '@/lib/monitorWidgets';
```

- [ ] **Step 2: wire the hook** — right after `const isOwner = isPlatformOwner(user?.email);`:

```tsx
  const widgetsQuery = useMonitorWidgets(isOwner);
  const uptimeByKey = bindUptime(widgetsQuery.data?.uptime ?? []);
```

- [ ] **Step 3: enrich the grid rows.** In the services `.map`, replace the detail `<p>` (the one with `Verificat …` / `Fără date de verificare`) with:

```tsx
                      <p className="text-xs text-muted-foreground leading-tight">
                        {s.lastCheckedAt
                          ? `Verificat ${formatDistanceToNow(new Date(s.lastCheckedAt), { locale: ro, addSuffix: true })}`
                          : 'Fără date de verificare'}
                        {uptimeByKey[s.key]?.availability != null &&
                          ` · Uptime 30z: ${uptimeByKey[s.key].availability?.toFixed(2)}%`}
                        {uptimeByKey[s.key]?.lastResponseMs != null &&
                          ` · ~${uptimeByKey[s.key].lastResponseMs}ms`}
                      </p>
```

- [ ] **Step 4: replace the links card.** Swap the entire `{isOwner && ( <Card …> Dashboard-uri externe … </Card> )}` block with:

```tsx
      {isOwner && <MonitorWidgets data={widgetsQuery.data ?? EMPTY_WIDGETS} />}
```

- [ ] **Step 5:** `npm run typecheck` → 0 errors; Biome clean.
- [ ] **Step 6: commit** — `feat(monitorizare): wire widgets into Monitorizare + uptime on grid rows`

---

## Task 6: Fix the e2e spec (latent CI failure)

**Files:** Modify `tests/e2e/admin-monitorizare.spec.ts`

The current spec asserts `Dashboard-uri externe` + Sentry/Better Stack links are VISIBLE — but the CI creds (TEST_PLATINUM) are a **non-owner** saas_admin, and since the owner-gate those elements are hidden → the spec fails wherever creds exist. Fix it to assert the non-owner contract.

- [ ] **Step 1:** Replace the first test's assertions block with:

```ts
    await expect(page.getByRole('heading', { name: 'Monitorizare' })).toBeVisible();
    await expect(page.getByText('Servicii monitorizate')).toBeVisible();
    // Non-owner saas_admin: external consoles + widgets are owner-only and must NOT render.
    await expect(page.getByText('Alte console')).not.toBeVisible();
    await expect(page.getByText('Vercel — ultimul deploy')).not.toBeVisible();
    await expect(page.getByRole('link', { name: /Sentry/ })).not.toBeVisible();
    await expect(page.getByRole('link', { name: /Deschide/ })).not.toBeVisible();
```
(Keep `collectErrors` / `assertNoFatalErrors` and the second "Stare sistem" test unchanged.)

- [ ] **Step 2:** `npx playwright test tests/e2e/admin-monitorizare.spec.ts` → PASS or SKIP (no creds locally).
- [ ] **Step 3: commit** — `test(monitorizare): e2e asserts owner-only UI hidden for non-owner admin`

---

## Task 7: Full verification (controller)

- [ ] `npm run typecheck` → 0 errors
- [ ] `npx vitest run` → all green (quote summary; expect +10 tests)
- [ ] Biome on all touched files → clean
- [ ] `npx playwright test tests/e2e/admin-monitorizare.spec.ts` → green/skip
- [ ] Live curl of `monitor-widgets` → real Vercel/Resend/uptime data, `sentry:null`
- [ ] Browser (non-owner session, admin.localhost:8080): board intact, NO widgets/console links, zero app console errors
- [ ] `mcp__gitnexus__detect_changes` → expected scope
- [ ] Report; ask the user about merge (explicit request required) + remind about `SENTRY_AUTH_TOKEN`.

## Self-review notes

- Spec coverage: widgets (T2/T4), uptime enrichment (T2 fetchUptime + T5), fail-soft (T2), owner-only + enabled gating (T3/T5), Alte console (T4), e2e CI fix (T6), Sentry dark-until-token (T2/T4). ✓
- Type consistency: `MonitorWidgetsPayload`/`UptimeEntry`/`EMPTY_WIDGETS` defined T1, consumed by T2 (mirrored field names), T3, T4, T5. `DeepLink.icon` reused for WidgetShell icon type. ✓
- No placeholders; all code complete; commands with expected output. ✓
