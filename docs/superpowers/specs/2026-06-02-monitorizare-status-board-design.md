# Monitorizare — Admin Status Board (Design)

- **Date:** 2026-06-02
- **Status:** Approved design → implementation plan next
- **Replaces:** the original "set up Grafana monitoring" instinct from the support-module brainstorm. After research, full Grafana was judged overkill for the stated goal (see Decisions).

## Goal

One admin-only page (`/administrare/monitorizare`, nav item **Monitorizare** in the *Operare* group) that shows a **live green/red view of the whole production stack** plus one-click access to every external monitor/dashboard — so the operator can "see live what's happening" from a single screen. A compact **"Stare sistem"** card on the main admin dashboard surfaces the headline (X/Y services up) and links into the full page.

## Non-goals (YAGNI)

- No Grafana / Prometheus / Alloy stack. No metrics scraping, no secret RLS-bypassing metrics key, no agents on droplets.
- No in-app historical uptime charts — link out to the Better Stack status page for history.
- No custom alerting engine — Better Stack sends down-alerts (Slack/email/phone) from its own UI.
- No change to the dealer app; this is admin-host only.

## Decisions & rationale

1. **Light status board, not Grafana.** The goal is a "green/red + recent incidents" glance, which is a status-board job. Grafana answers "why/when is the DB about to break" (capacity forensics) and carries the most ops weight. Chosen: defer Grafana entirely; it stays documented in `docs/infra/monitoring.md` as an optional future deep-dive, not stood up.
2. **Better Stack (free) as the check engine.** $0/mo, **no commercial-use restriction** (unlike UptimeRobot free, which became non-commercial-only Dec 2024 — our current 3 free monitors are a ToS violation for a revenue SaaS). Better Stack free: 10 monitors @ 3-min, status page + custom domain, official embeddable badge + JSON status API, Slack/email + 1 phone-call alert. Replaces the UptimeRobot monitors.
3. **Surface natively via a server-side fetch, not an iframe.** A Supabase edge function holds the Better Stack API token server-side, normalizes the response, and the SPA renders native green/red dots styled to match the CRM. Avoids CORS / X-Frame / clickjacking issues and keeps the token out of the browser. Matches the existing `health` edge fn + `useSystemStatus` hook pattern.
4. **Supabase edge fn, not a Vercel `api/` function.** Keeps us off the Vercel Hobby 12-function cap; the project already runs edge functions and stores function secrets in Supabase.

## Architecture / data flow

```
Better Stack (free) — runs the actual checks every 3 min
        │  monitors REST API   (auth: BETTERSTACK_API_TOKEN — secret)
        ▼
Supabase edge fn  monitor-status
        │  verify_jwt = true (admin SPA passes its session)
        │  holds the token server-side, normalizes, caches ~30s, FAIL-SOFT
        ▼  GET → { services: [...], incidents: [...], fetchedAt }
useMonitorStatus  (TanStack Query, refetchInterval ~60s)
        ▼
AdminMonitorizare page  →  KPI strip + native status grid + incidents + deep-links
        +  "Stare sistem" card on AdminDashboard (headline + link in)
```

The existing public `health` edge fn (`supabase/functions/health/index.ts`) is reused for live Supabase API latency (it already returns `{status, checks.database, response_ms, timestamp}`).

## Components

### Backend
- **New edge fn `supabase/functions/monitor-status/index.ts`**
  - `verify_jwt = true` (internal, admin-only; non-sensitive aggregate data but gated for defense in depth).
  - Reads `BETTERSTACK_API_TOKEN` from function secrets; calls the Better Stack monitors API.
  - Returns normalized JSON:
    ```ts
    {
      services: Array<{
        key: string;            // stable slug (e.g. "app", "supabase-health", "documenso")
        label: string;          // RO label
        status: 'up' | 'down' | 'paused' | 'unknown';
        lastCheckedAt: string | null;
        responseMs: number | null;
        monitorUrl: string | null; // link to the Better Stack monitor
      }>;
      incidents: Array<{ id: string; title: string; status: string; startedAt: string; url: string }>;
      fetchedAt: string;
      configured: boolean;       // false when token unset
    }
    ```
  - **Fail-soft contract:** Better Stack unreachable / errors → every service `status:'unknown'`, `incidents:[]`, never a 5xx. Token unset → `configured:false` + empty arrays (page renders deep-links + a setup hint, not a crash).
  - Short server-side cache (~30s) so rapid SPA refetches don't hit Better Stack's rate limit.
  - The Better Stack response → normalized shape transform lives in a **pure, unit-testable function** in a shared module so Vitest can cover it without Deno.

### Frontend
- **`src/lib/monitorLinks.ts`** — central registry (like `supportLabels.ts`): service key → `{ label, dashboardUrl, icon, group: 'operational' | 'servicii' }`. Single source of truth for labels + deep-link URLs.
- **`src/hooks/useMonitorStatus.ts`** — TanStack Query hook calling `monitor-status`; `refetchInterval ~60s`; exposes loading/error/data. Returns the normalized status.
- **`src/pages/admin/AdminMonitorizare.tsx`** — composed from the canonical admin primitives:
  - `AdminPageHeader` (title "Monitorizare" + short description).
  - `AdminKPIStrip` — *Servicii online X/Y · Incidente active · Uptime 30z* (uptime from Better Stack where available; omit/grey if not).
  - **Status grid** — one card/row per service: colored dot (green up / red down / grey unknown / muted paused), name, latency (where known), last-checked, and a "Deschide" link to that service's dashboard.
  - **"Incidente recente"** section from Better Stack incidents (empty state when none).
  - **"Dashboard-uri externe"** — two button rows from `monitorLinks`: *Operațional* (Better Stack · Sentry · Supabase · Vercel) and *Servicii* (Cloudflare · Stripe · Resend · DigitalOcean · Documenso).
  - `AdminStateBlock` for loading/error; on status-fetch error the deep-links still render.
  - Fold the existing `AdminSystemStatus` (internal API health + heartbeat) into this page instead of duplicating it.
- **`AdminDashboard`** — add a compact **"Stare sistem"** card: headline `Servicii online X/Y` + a green/red summary dot + a "Vezi monitorizare" link to `/administrare/monitorizare`. Uses the same `useMonitorStatus` hook.
- **Routing** — `src/routes/AdminRoutes.tsx`: lazy import `AdminMonitorizare` + `<Route path="/administrare/monitorizare" element={<AdminMonitorizare />} />` (inherits ProtectedRoute saas_admin + RequireAdminMfa + AdminLayout).
- **Nav** — `src/components/layout/AdminSidebar.tsx`: add `{ title: 'Monitorizare', url: '/administrare/monitorizare', icon: Activity }` to the *Operare* group (`opsItems`).

## Deep-link registry (initial)

| Group | Service | URL |
|---|---|---|
| Operațional | Better Stack | status page URL (set after setup) + `https://uptime.betterstack.com` |
| Operațional | Sentry | `https://primkron.sentry.io` |
| Operațional | Supabase | `https://supabase.com/dashboard/project/rlimecnytanppzmgbtlp` |
| Operațional | Vercel | project dashboard (slug resolved at implementation) |
| Servicii | Cloudflare | `https://dash.cloudflare.com` |
| Servicii | Stripe | `https://dashboard.stripe.com` |
| Servicii | Resend | `https://resend.com` |
| Servicii | DigitalOcean | `https://cloud.digitalocean.com` |
| Servicii | Documenso | `https://semneaza.primkron.ro` |

## Better Stack setup — division of labor

- **Operator (you), ~10 min:** create the free Better Stack account, generate an API token, paste it to the session. It is stored in `.env.local` + Supabase function secret `BETTERSTACK_API_TOKEN` — never committed to the repo or written to markdown.
- **Implementation (me), via the Better Stack API once the token exists:** create the monitors — `app.primkron.ro`, the Supabase `health` edge fn (`https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health`, expect 200), `semneaza.primkron.ro/api/health`. Optionally a `status.primkron.ro` status page (CNAME). **Never** monitor `admin.primkron.ro` (Cloudflare Access returns false "down"/challenge signals).
- After Better Stack is live, **decommission the UptimeRobot monitors** (resolves the ToS issue) and update `docs/infra/monitoring.md`.

## Error handling

- Edge fn never 5xx's on a downstream failure — returns `unknown`/`configured:false`.
- Hook surfaces a muted "Status indisponibil" state via `AdminStateBlock`; deep-links remain usable.
- Server-side cache guards the Better Stack rate limit.

## Testing

- **Vitest:** the pure normalizer (Better Stack JSON → `services`/`incidents`), the `monitorLinks` registry shape, and `useMonitorStatus` states (loading / unknown / up / down / not-configured) with a mocked fetch.
- **Playwright:** sign in as saas_admin (TEST_PLATINUM), navigate to Monitorizare, assert the grid + both deep-link rows render; assert the "Stare sistem" card on the dashboard links through.
- **Browser verify (Brave DevTools):** `http://admin.localhost:8080/administrare/monitorizare` — zero console errors, dots render, links open in new tabs.
- **Done gates:** `npm run typecheck` zero errors, `npx vitest run` green, `npx playwright test` green for the new spec, biome clean.

## Open operator actions (tracked, not blockers to start)

1. Create Better Stack account + API token → hand to session (→ `.env.local` + `BETTERSTACK_API_TOKEN` Supabase secret).
2. After cutover: remove UptimeRobot monitors; update `docs/infra/monitoring.md`.
