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
    // sentry-trace + baggage: the SPA's Sentry tracing propagates them to
    // *.supabase.co (index.html tracePropagationTargets); without them the
    // CORS preflight fails and the browser logs net::ERR_FAILED. Same
    // pattern as fetch-bnr-rate / lookup-cui.
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, sentry-trace, baggage',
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
