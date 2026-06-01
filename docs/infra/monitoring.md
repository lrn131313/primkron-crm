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

## Option B — Grafana Cloud Synthetic Monitoring (the "grafana")

Grafana Cloud's **free** tier includes **Synthetic Monitoring**: k6-powered probes from
multiple regions that record uptime, latency, SSL-expiry and status-code history, and
**auto-provision dashboards** — no Prometheus, exporter, or custom dashboard JSON needed.
This is the richer version of the pinger (history + latency graphs + multi-region).

1. Create a free stack at **grafana.com** (pick an EU region).
2. Left nav → **Testing & synthetics → Synthetics** → **Add check** → type **HTTP**.
3. Add the same three targets as the UptimeRobot table above. For each:
   - **Probe locations**: pick 1–2 EU probes (Frankfurt/Amsterdam) — closest to RO.
   - **Frequency**: 60s (free tier allows it for a handful of checks).
   - **Valid status codes**: `200`. (For the health check you may also add `503` to the
     *alerting* rule as "DB degraded" rather than "host down" — see step 5.)
   - **TLS**: enable "Alert if the SSL certificate expires within 7 days".
4. Save. Grafana provisions the **Synthetic Monitoring** dashboard automatically
   (Dashboards → Synthetic Monitoring) — uptime %, latency p50/p95, reachability map.
5. **Alerting**: Alerts & IRM → Alert rules → the synthetic checks expose
   `probe_success` and `probe_http_status_code`. A starter rule:
   `probe_success{instance="…/health"} == 0 for 2m` → notify your contact point
   (email/Telegram). Add a separate warn rule on HTTP `503` to distinguish
   "DB degraded" from "whole host unreachable".

### If you want a custom panel on the health JSON
The Synthetic Monitoring dashboards already chart latency from the probe. If you also
want to graph the **DB latency the endpoint itself reports** (`checks.database.latency_ms`),
install the free **Infinity** data-source plugin, point it at the health URL, and parse
`$.checks.database.latency_ms`. Note Infinity is a *live* query (no history) — for
historical DB-latency trends, prefer the probe latency the Synthetic check already stores.

---

## Recommendation

Start with **UptimeRobot** (5 minutes, covers the "is it down → email me" need). Add
**Grafana Cloud Synthetic Monitoring** when you want latency history, SSL-expiry alerts,
and multi-region reachability in one dashboard. Both hit the same three URLs, so there's
no extra backend work — the `health` endpoint is already live.
