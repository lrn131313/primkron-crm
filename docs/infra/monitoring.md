# Monitoring & uptime

How we know the platform is up, and how the monitors are wired.
**Read before changing the health endpoint or the monitor targets.**

## What watches what

| Layer | What proves it's alive | Watched by |
|---|---|---|
| Frontend (Vercel) | `GET https://app.primkron.ro` → 200 | **Better Stack** |
| Backend + DB (Supabase) | `GET …/functions/v1/health` → 200 (real Postgres round-trip) | **Better Stack** |
| E-signature (Documenso, DO droplet) | `GET https://semneaza.primkron.ro/api/health` → 200 | **Better Stack** |
| App errors / exceptions | Sentry (already live, free tier) | Sentry alerts |

Sentry covers *errors*. Better Stack fills the **uptime/latency** gap — "is the thing
reachable at all", which Sentry can't tell you (a hard-down service throws no client
events). Both are surfaced together in the admin **Monitorizare** page.

## The in-app Monitorizare page

`admin.primkron.ro/administrare/monitorizare` (saas_admin only). A live green/red board:
- KPI strip (servicii online X/Y · incidente active · sursă date) + per-service status grid
  + active-incidents section + deep-links to every external dashboard.
- A compact **"Stare sistem"** card on the main admin dashboard links into it.

Data path (no iframes, token stays server-side):
```
Better Stack (free) ──REST──▶ Supabase edge fn `monitor-status` ──▶ useMonitorStatus ──▶ page
   (runs the checks)          (holds BETTERSTACK_API_TOKEN,            (TanStack Query,
                               normalizes, fail-soft)                   polls 60s)
```
- Edge fn: `supabase/functions/monitor-status/index.ts` (`verify_jwt: true`). Fetches
  `GET /api/v2/monitors` + `GET /api/v3/incidents`, trims to non-sensitive fields. **Fail-soft:**
  token unset → `configured:false`; upstream error → empty + `configured:true`; never a 5xx,
  so the page (and its deep-links) always render.
- Normalizer/registry/hook: `src/lib/monitorStatus.ts`, `src/lib/monitorLinks.ts`, `src/hooks/useMonitorStatus.ts`.

## The health endpoint

Supabase Edge Function `health` (`supabase/functions/health/index.ts`).

```
GET https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health
```

- **Public, no auth** (`verify_jwt: false`) — monitors can't present a Supabase JWT.
- Does a real, cheap Postgres round-trip (`select id from subscription_plans limit 1` via
  PostgREST with the anon key) so it proves the *DB path*, not just that the function host is up.
- Returns **only non-sensitive status** — never counts, IDs, or PII.
- **HTTP 200** when healthy, **HTTP 503** when the DB check fails → a monitor can trip on the
  status code alone.

Sample 200 body:

```json
{
  "status": "ok",
  "checks": { "database": { "ok": true, "latency_ms": 41, "error": null } },
  "response_ms": 42,
  "timestamp": "2026-06-01T19:19:19.596Z"
}
```

Redeploy after edits: `mcp__supabase__deploy_edge_function` (name `health`, `verify_jwt: false`).

---

## Uptime — Better Stack (LIVE)

Free tier: 10 monitors @ 3-min interval, status page + custom domain, email/Slack/1 phone
alert, no commercial-use restriction. **This replaced UptimeRobot** (whose free tier became
non-commercial-only in Dec 2024 — a ToS problem for a revenue SaaS).

**Live monitors** (created via the API, 3-min interval, email alerts on):

| Name | URL | Expected |
|---|---|---|
| App Primkron | `https://app.primkron.ro` | 200 |
| Supabase API/DB | `https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health` | 200 (503 = DB down) |
| Documenso | `https://semneaza.primkron.ro/api/health` | 200 |

- Do **not** monitor `admin.primkron.ro` — it sits behind Cloudflare Access, so a ping hits
  the OTP/challenge page, not the app (false "up"/"down").
- **Secret:** `BETTERSTACK_API_TOKEN` — in `.env.local` **and** as a Supabase function secret
  (`POST /v1/projects/{ref}/secrets`, or Dashboard → Edge Functions → Secrets). Never in the repo.
  Rotate in Better Stack → update both places if it's ever exposed.
- Alerts (email/Slack/phone) are configured in the Better Stack UI, not in our code.

**Manage monitors via the API** (token from `.env.local`, never echo it):
```bash
source .env.local
# list
curl -s https://uptime.betterstack.com/api/v2/monitors -H "Authorization: Bearer $BETTERSTACK_API_TOKEN"
# create
curl -s -X POST https://uptime.betterstack.com/api/v2/monitors \
  -H "Authorization: Bearer $BETTERSTACK_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"monitor_type":"status","url":"https://…","pronounceable_name":"…","check_frequency":180,"email":true}'
```

> **UptimeRobot is retired.** Its 3 monitors should be deleted/paused in the UptimeRobot
> dashboard (manual — done outside this repo). It is no longer part of the stack.

---

## Grafana Cloud + Supabase Metrics API (DB/infra forensics) — LIVE (2026-06-11)

This is the "metrici detaliate" surface — *why/when* the DB is about to break (CPU, IO, WAL,
connections), **not** uptime (Better Stack covers that). Stood up 2026-06-11.

- **Stack:** `https://primkron.grafana.net` (Grafana Cloud free, **EU Germany** / prod-eu-west,
  instance ID 1675402). Free-tier budget: ~2.4k of 10k active series, 14-day retention.
- **Ingest:** the official **Supabase integration** (by Grafana Labs) runs an agentless scrape job
  `primkron-supabase` every **1 min** against the Metrics API
  (`https://rlimecnytanppzmgbtlp.supabase.co/customer/v1/privileged/metrics`, ~2.4k series —
  Postgres, pgbouncer, host CPU/mem/disk). No agents on any droplet.
- **Credential:** HTTP Basic `service_role` / **dedicated secret key** `grafana_metrics`
  (`sb_secret_…`, api-key id `c57010a0-…`, created via Management API
  `POST /v1/projects/{ref}/api-keys`). Stored in `.env.local` as `SUPABASE_GRAFANA_METRICS_KEY`
  + Grafana's credential store only. Rotatable/revocable independently of the master service_role
  key (Supabase Dashboard → API keys, or the Management API).
- **Dashboards:** bundled with the integration (CPU/mem/disk gauges, Postgres connections, query
  stats, pgbouncer). Reading note: the red "RAM + Cache" gauge is NORMAL (Linux page cache);
  watch "RAM Used" and **Root FS Used** instead.
- **Alerting: deliberately NOT in Grafana.** Better Stack remains the only alarm (avoids the
  paid Grafana IRM dependency). Grafana is the forensics tool you open on demand — linked
  owner-only from the admin Monitorizare page ("Alte console" → Grafana).

---

## Recommendation

- **Better Stack** — "is it reachable → email me" (uptime/down alerts). **Live.**
- **Sentry** — errors/exceptions. **Live.**
- **Grafana Cloud** — DB/infra trend forensics. **Live** (dashboards only, no alerting).

Better Stack + Sentry tell you *something broke*; Grafana tells you *why / when it's about to*.
