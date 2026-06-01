# Infrastructure inventory

What's running where, who pays, and what each piece does.
**Read before touching infra; update on every change.**

| Provider | Resource | Purpose | Cost (€/lună) | Region |
|---|---|---|---|---|
| **Vercel** | `primkron-crm` (Hobby) | Frontend (Vite/React) + 6 Serverless Functions (api/*) | 0 | global edge |
| **Supabase** | `rlimecnytanppzmgbtlp` (Free) | Postgres + Auth + Storage + Edge Functions | 0 | eu-central |
| **DigitalOcean** | Droplet `documenso-prod` (s-1vcpu-1gb) | Self-hosted Documenso (e-signature) | ~$6 / lună | FRA1 |
| **Cloudflare** | DNS (Free) | Domains primkron.ro, app.primkron.ro, semneaza.primkron.ro | 0 | global |
| **Resend** | SMTP relay (Free tier 3k emails) | Outbound emails (CRM + Documenso signing) | 0 | n/a |
| **Sentry** | Error tracking (Free tier 5k events) | Frontend + serverless error reporting | 0 | EU |
| **Stripe** | Test keys → live (when ready) | Subscription billing | 0 (until live) | n/a |

**Total recurent: ~$6/lună** (only DigitalOcean Droplet bills monthly today).

---

## DigitalOcean Droplet — what it does

**Why we have it:** Documenso (e-signature platform, Open Source AGPLv3,
fork at `lrn131313/documenso-primkron`) needs a long-running Node.js +
Postgres + Caddy stack. Vercel can't host it (it's a stateful app, not a
serverless function), and Documenso community edition's API supports the
full document lifecycle for free — only the official SaaS is paid.

**Public host:** https://semneaza.primkron.ro
**Public IP:** `138.68.109.191` (Cloudflare A record points here)
**Spec:** Ubuntu 24.04, 1 vCPU, 1 GB RAM, 25 GB SSD — the cheapest tier ($6/mo).
**Region:** FRA1 (Frankfurt) — closest to RO users.

### What runs on it

```
/opt/documenso/
├── docker-compose.yml   ← service definitions (Postgres, Documenso, Caddy)
├── Caddyfile            ← reverse-proxy + auto-HTTPS via Let's Encrypt
└── .env                 ← all secrets (NOT committed; values in .env.local)
```

Three containers:
1. `documenso-database-1` — Postgres 15 (Documenso's own DB, separate from Supabase)
2. `documenso-documenso-1` — the e-signature app (custom image `primkron/documenso:v2.10.1-primkron`, built from our fork)
3. `documenso-caddy-1` — reverse proxy at port 443 → Documenso :3000

### Why not just use Vercel for this too?

* Documenso is a Remix app + workers + cron jobs + persistent Postgres. Vercel functions are stateless / max 30s.
* DocuSeal community + Documenso both gate "convert HTML/PDF → template via API" behind self-hosting (no SaaS free tier covers it).
* Cost: $6/mo Droplet vs. >$50/mo for Vercel + managed Postgres + a long-running worker.

### How to ssh / debug

```bash
ssh root@138.68.109.191
cd /opt/documenso
docker compose ps                  # health check (all should be Up)
docker compose logs documenso -f   # tail Documenso logs
docker compose pull && docker compose up -d   # update Documenso/Caddy

# Backup Documenso DB (manual, weekly):
docker exec documenso-database-1 pg_dump -U documenso documenso > docs-backup-$(date +%F).sql
```

### Outgoing traffic

* **SMTP via Resend** at `smtp.resend.com:2587` (DigitalOcean blocks the
  standard 25/465/587 ports — Resend exposes 2587 for cloud providers
  that block them).
* **Webhooks → CRM** at `https://app.primkron.ro/api/docuseal-webhook`
  (endpoint name is legacy — handles Documenso events, see CRM code).

### Customizations vs. upstream Documenso

* Source repo: <https://github.com/lrn131313/documenso-primkron> (AGPLv3
  disclosure of our modified source)
* Docker image built locally + transferred to Droplet via `docker save | ssh docker load`
* Branding: PrimKron logo + RO locale; per-organisation `hidePoweredBy=true`
  flag in DB suppresses the "Powered by Documenso" footer.

---

## Cloudflare DNS

Domain: `primkron.ro` (registrar: separate, DNS managed at Cloudflare).
Records:
* `app.primkron.ro` → CNAME → Vercel (`cname.vercel-dns.com`)
* `semneaza.primkron.ro` → A → `138.68.109.191` (Droplet, **DNS-only / gray cloud** — Caddy needs HTTP-01 reach for TLS renewal)
* `primkron.ro` → marketing site at Vercel (separate Next.js project)

---

## Monitoring & uptime

Uptime/latency monitoring is documented in **[`monitoring.md`](./monitoring.md)**.
TL;DR: a public Supabase Edge Function `health`
(`https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/health`) does a real DB
round-trip and returns 200/503; external monitors (UptimeRobot and/or Grafana
Cloud Synthetic Monitoring) ping it plus `app.primkron.ro` and
`semneaza.primkron.ro/api/health`. Sentry already covers app errors; this covers
"is it reachable at all".

---

## What changes the cost

If we hit any of these, costs go up:

| Trigger | New cost |
|---|---|
| Move to Vercel Pro plan (>12 functions, faster builds) | +$20/mo |
| Supabase Pro tier (>500MB DB, daily backups) | +$25/mo |
| DigitalOcean upgrade to s-1vcpu-2gb (if Documenso OOMs) | +$6/mo (= $12 total) |
| Resend Pro (>3k emails/mo) | +$20/mo |
| Sentry Team plan | +$26/mo |

**None of these are needed today.** Re-evaluate when:
* CRM has >5 active dealerships
* Documenso processes >50 contracts/mo (current: a few test contracts)
* Email volume exceeds 3k/mo

---

## Update this file when

* Provisioning a new resource
* Migrating a service between providers
* Subscription tier changes
* Adding/removing a domain
