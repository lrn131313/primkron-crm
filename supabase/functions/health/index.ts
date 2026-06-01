import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

// Public, unauthenticated health probe for external uptime monitors
// (UptimeRobot, Grafana Cloud Synthetic Monitoring, etc.). It deliberately
// returns ONLY non-sensitive status — never row counts, IDs, or PII — and does
// the minimum work needed to prove the DB path is alive. HTTP 200 = healthy,
// 503 = degraded, so a monitor can trip on the status code alone without
// parsing the body. verify_jwt is disabled because monitors cannot present a
// Supabase JWT; this is a public-by-design endpoint.

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }

  const startedAt = Date.now();
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  // Least privilege: use the ANON key, never the service role. A 200 from
  // PostgREST still proves the function→PostgREST→Postgres path is alive (RLS may
  // filter the row set to zero — that's fine, the query still executed in Postgres).
  // A public, unauthenticated probe must not carry an RLS-bypassing credential.
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  let dbOk = false;
  let dbLatencyMs: number | null = null;
  let dbError: string | null = null;

  try {
    const t0 = Date.now();
    // Cheap real round-trip to Postgres via PostgREST. subscription_plans is a
    // tiny static table that always exists; select=id&limit=1 keeps it minimal.
    const res = await fetch(`${supabaseUrl}/rest/v1/subscription_plans?select=id&limit=1`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
    });
    dbLatencyMs = Date.now() - t0;
    dbOk = res.ok;
    if (!res.ok) dbError = `postgrest_${res.status}`;
    // Drain the body so the connection closes cleanly.
    await res.text();
  } catch {
    // Opaque code only — never echo the raw exception (it can carry internal
    // detail) into a public response body. Real detail lives in the edge logs.
    dbError = 'fetch_failed';
  }

  const healthy = dbOk;
  const body = {
    status: healthy ? 'ok' : 'degraded',
    checks: {
      database: { ok: dbOk, latency_ms: dbLatencyMs, error: dbError },
    },
    response_ms: Date.now() - startedAt,
    timestamp: new Date().toISOString(),
  };

  return new Response(JSON.stringify(body), {
    status: healthy ? 200 : 503,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  });
});
