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
    // sentry-trace + baggage: the SPA's Sentry tracing propagates them to
    // *.supabase.co (index.html tracePropagationTargets); without them the
    // CORS preflight fails and the browser logs net::ERR_FAILED. Same
    // pattern as fetch-bnr-rate / lookup-cui.
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, sentry-trace, baggage',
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
    started_at?: string | null;
    resolved_at?: string | null;
    url?: string | null;
  };
}

async function bsGet(path: string, token: string): Promise<{ data?: unknown[] }> {
  const res = await fetch(`${BS_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (!res.ok) {
    await res.text().catch(() => {});
    throw new Error(`betterstack_${res.status}`);
  }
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
      startedAt: i.attributes?.started_at ?? null,
      resolvedAt: i.attributes?.resolved_at ?? null,
      url: i.attributes?.url ?? null,
    }));

    return new Response(JSON.stringify({ monitors, incidents, configured: true, fetchedAt: now }), {
      status: 200,
      headers,
    });
  } catch (_err) {
    // Upstream hiccup → unknown state (configured=true, empty arrays), never 5xx.
    return new Response(
      JSON.stringify({ monitors: [], incidents: [], configured: true, fetchedAt: now }),
      { status: 200, headers }
    );
  }
});
