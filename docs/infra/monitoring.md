# Monitoring & uptime

How we know the platform is up, and what to do to wire the external monitors.
**Read before changing the health endpoint or the monitor targets.**

## What watches what

| Layer | What proves it's alive | Watched by |
|---|---|---|
| Frontend (Vercel) | `GET https://app.primkron.ro` → 200 | UptimeRobot + Grafana SM |
| Backend + DB (Supabase) | `GET …/functions/v1/health` → 200 (real Postgres round-trip) | UptimeRobot + Grafana SM |
| E-signature (Documenso, DO droplet) | `GET https://semneaza.primkron.ro/api/health` → 200 | UptimeRobot + Grafana SM |
| App errors / exceptions | Sentry (already live, free tier) | Sentry alerts |

Sentry already covers *errors*. The gap this fills is **uptime/latency** — "is the
thing reachable at all", which Sentry can't tell you (a hard-down service throws no
client events).

## The health endpoint

Supabase Edge Function `health` (`supabase/functions/health/index.ts`).

```
GET https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health
```

- **Public, no auth** (`verify_jwt: false`) — monitors can't present a Supabase JWT.
- Does a real, cheap Postgres round-trip (`select id from subscription_plans limit 1`
  via PostgREST with the service key) so it proves the *DB path*, not just that the
  function host is up.
- Returns **only non-sensitive status** — never counts, IDs, or PII.
- **HTTP 200** when healthy, **HTTP 503** when the DB check fails → a monitor can trip
  on the status code alone.

Sample 200 body:

```json
{
  "status": "ok",
  "checks": { "database": { "ok": true, "latency_ms": 41, "error": null } },
  "response_ms": 42,
  "timestamp": "2026-06-01T19:19:19.596Z"
}
```

Redeploy after edits: `mcp__supabase__deploy_edge_function` (name `health`,
`verify_jwt: false`) — or `supabase functions deploy health --no-verify-jwt`.

---

## Option A — UptimeRobot (the simple pinger)

Free tier: 50 monitors, 5-minute interval, email/Telegram/Slack alerts. ~5 min to set up.

1. Create an account at **uptimerobot.com**.
2. **+ Add New Monitor** → type **HTTP(s)** → create one each:

   | Friendly name | URL | Expected |
   |---|---|---|
   | Primkron App | `https://app.primkron.ro` | 200 |
   | Primkron API/DB | `https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health` | 200 (503 = DB down) |
   | Primkron Semnături | `https://semneaza.primkron.ro/api/health` | 200 |

3. Interval **5 min** (free-tier minimum).
4. **My Settings → Add Alert Contact**: your email (+ optional Telegram/Slack), then
   tick it on each monitor.
5. Do **not** monitor `admin.primkron.ro` — it sits behind Cloudflare Access, so a
   ping hits the OTP page, not the app (false "up").

That's it — three green checks and you'll get an email the moment any layer hard-downs.

---

## Option B — Grafana Cloud + Supabase Metrics API (real DB/infra dashboards)

This is the "metrici detaliate" surface — **not** uptime (UptimeRobot already covers that).
Every Supabase project exposes a Prometheus-compatible Metrics API
(`https://rlimecnytanppzmgbtlp.supabase.co/customer/v1/privileged/metrics`, ~200 series:
CPU, IO, WAL, connections/pgbouncer, memory, disk, replication). Grafana Cloud scrapes it
and renders the official 200+-chart dashboard. Verified live for our project (HTTP 200).

**Auth:** HTTP Basic — username `service_role`, password = a Supabase **secret API key**.
Prefer a *dedicated metrics key* over the master `service_role` JWT: Supabase Dashboard →
**Project Settings → API keys → create a secret key** (scope it for metrics automation).
The key is stored in Grafana Cloud's encrypted credential store, never in our repo.

1. Sign up at **grafana.com** → create a free **Grafana Cloud** stack (EU region) with
   Prometheus enabled.
2. **Connections → Add new connection → Supabase**. Provide:
   - Project ref: `rlimecnytanppzmgbtlp`
   - Metrics endpoint: `https://rlimecnytanppzmgbtlp.supabase.co/customer/v1/privileged/metrics`
   - Basic Auth: `service_role` / `<secret key>`
   - Scrape interval: **60s**. Test the connection.
3. **Import the dashboard:** Dashboards → New → Import → paste the raw JSON from
   `https://raw.githubusercontent.com/supabase/supabase-grafana/refs/heads/main/grafana/dashboard.json`
   → pick the Prometheus datasource that receives the Supabase metrics.
4. **Alerts (optional):** start from
   `https://github.com/supabase/supabase-grafana/blob/main/docs/example-alerts.md`
   (disk saturation, long-running queries, connection saturation, replication lag).

**Security note:** the metrics key is an RLS-bypassing credential. Use a dedicated secret
key (not the master `service_role` JWT), keep it only in Grafana's credential store, and
rotate on a cadence. This is the same class of concern as the deferred
`cleanup-dealership-storage` trigger token — see the infra README.

---

## Recommendation

Two complementary layers, both free:
- **UptimeRobot** — "is it reachable → email me" (uptime/down alerts). Already configured.
- **Grafana Cloud + Supabase Metrics API** — "how healthy is the DB" (CPU, connections,
  IO, query throughput history). Set up via Option B.

UptimeRobot tells you *something broke*; Grafana tells you *why / when it's about to*.
