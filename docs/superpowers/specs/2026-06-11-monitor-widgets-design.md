# Monitor Widgets — Live data cards on Monitorizare (Design)

- **Date:** 2026-06-11
- **Status:** Approved (user: "Facem cum recomanzi tu" — variant A)
- **Extends:** `2026-06-02-monitorizare-status-board-design.md` (shipped). Same principles: server-side tokens, fail-soft, owner-only, no iframes.

## Goal

Replace the flat link-button rows in the owner-only **"Dashboard-uri externe"** card with **native live-data widget cards** (the user's "embed + link subtil"): Vercel (latest deploy), Sentry (errors 24h), Resend (recent emails), plus **uptime % / response-time enrichment** on the existing Better Stack status grid rows. Services without a widget keep a discreet "Alte console" link row.

## Why not iframes (decided)

External dashboards (Vercel/Stripe/Sentry/…) send `X-Frame-Options: DENY` / `frame-ancestors 'none'` and third-party cookie isolation would show login pages anyway. Rejected. Also rejected: client-side fetch with `VITE_*` tokens (tokens would land in the browser bundle). Chosen: **variant A** — one new edge fn, tokens server-side, ~5-min cadence (separate from the 60s status poll, so widget API outages can't stain the status board and we don't hammer external APIs).

## Architecture

```
Vercel API ─┐
Sentry API ─┤  (parallel, per-provider try/catch → null)
Resend API ─┼─▶ edge fn monitor-widgets (verify_jwt:true, tokens from secrets,
BS SLA API ─┘    trims/aggregates server-side, ALWAYS HTTP 200)
                  └▶ useMonitorWidgets (TanStack Query, refetch 5 min)
                       └▶ MonitorWidgets section (owner-only) + uptime enrichment on grid rows
```

## Edge fn `monitor-widgets` — payload contract

```ts
{
  vercel:  { state, commitMessage, commitSha, createdAt } | null,
  sentry:  { errors24h: number | null, topIssues: [{ title, count, permalink }] } | null,
  resend:  { sent7d, bounced7d, lastSubject, lastAt } | null,
  uptime:  [{ url, availability, lastResponseMs }],          // per BS monitor, 30-day SLA window
  configured: { vercel, sentry, resend, betterstack },        // booleans (token present?)
  fetchedAt: string
}
```

- **Per-provider fail-soft:** missing token → `null` + `configured.X=false`; upstream error → `null` + `configured.X=true`. Never a 5xx. Sentry ships dark until `SENTRY_AUTH_TOKEN` exists.
- **Privacy/trim:** Resend aggregation happens server-side (counts + ONE latest subject) — never ship raw email lists to the client.
- Endpoints (live-verified 2026-06-11 except Sentry):
  - Vercel: `GET https://api.vercel.com/v6/deployments?app=primkron-crm&target=production&limit=1` → `state/readyState`, `meta.githubCommitMessage/-Sha`, `created`.
  - Resend: `GET https://api.resend.com/emails?limit=100` → `{data:[{created_at,last_event,subject}]}`; aggregate sent/bounced over a 7-day window.
  - Better Stack: `GET /api/v2/monitors` (ids+urls) then per monitor `GET /api/v2/monitors/{id}/sla?from=<now-30d>&to=<now>` → `attributes.availability`; `GET /api/v2/monitors/{id}/response-times` → latest `eu` region `response_time` (s→ms).
  - Sentry (unverified, DE region per `js-de` CDN): base `https://de.sentry.io`, org `primkron` (both overridable via `SENTRY_BASE`/`SENTRY_ORG` secrets): `GET /api/0/organizations/{org}/stats_v2/?category=error&statsPeriod=24h&field=sum(quantity)` for the count + `GET /api/0/organizations/{org}/issues/?statsPeriod=24h&query=is:unresolved&sort=freq&limit=3` for top issues. Verified live once the token arrives; fail-soft until then.

## Secrets

`VERCEL_TOKEN` + `RESEND_API_KEY` copied from `.env.local` to Supabase function secrets (Management API — the MCP server is currently disconnected, curl fallback per CLAUDE.md). `SENTRY_AUTH_TOKEN` added by the operator later (Sentry → Settings → Auth Tokens, read scopes), then dropped into `.env.local` + secrets. Nothing in the repo or browser.

## Frontend

- `src/lib/monitorWidgets.ts` — types + pure helpers: `bindUptime(uptime, services)` (maps BS monitor URLs → service keys via existing `matchUrl`), null-safe view derivations. Vitest-covered.
- `src/hooks/useMonitorWidgets.ts` — `['admin','monitor-widgets']`, `refetchInterval 5min`, `staleTime 4min`.
- `src/components/admin/MonitorWidgets.tsx` — the 3 widget cards (header icon+name+subtle "Deschide" link; body 2-3 data lines; states: Neconfigurat / Indisponibil / data) + the filtered "Alte console" button row (DEEP_LINKS minus keys `vercel|sentry|resend`).
- `AdminMonitorizare.tsx` — replaces the "Dashboard-uri externe" card with `<MonitorWidgets />` (inside the existing `isOwner` gate) and appends `· Uptime 30z X% · ~Yms` to each status-grid row detail when uptime data is bound.
- Romanian UI text. Owner-gate unchanged (`isPlatformOwner`).

## Testing & verification

- Vitest: normalizer (uptime binding, null payloads), hook (mocked invoke incl. configured:false), **component test for the owner view** (mocked hooks — needed because all test/browser accounts are non-owner).
- Playwright (non-owner creds): asserts widgets/console links are NOT visible; status board intact.
- Live: curl the deployed fn (real Vercel/Resend/BS data; sentry null), browser check as non-owner, zero console errors. Owner visual check lands on the user after deploy.
- Gates: `npm run typecheck`, `npx vitest run`, biome, playwright — all green before merge. Merge to main only on explicit user request.

## Out of scope (YAGNI)

Stripe/Cloudflare/DigitalOcean widgets (deferred — Stripe has no real billing data yet, low daily value), historical charts, alerting, any iframe.
