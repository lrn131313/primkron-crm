# Documenso — self-hosted e-signature for PrimKron

Public host: `https://semneaza.primkron.ro`
DigitalOcean Droplet: `docuseal-prod` (FRA1, s-1vcpu-1gb, **$6/mo**)
Public IP: `138.68.109.191`

> Droplet name is legacy from the original DocuSeal install (2026-05-05).
> DocuSeal was swapped for Documenso on 2026-05-07 because DocuSeal
> community edition gates programmatic template/submission creation
> behind Pro. See `MEMORY.md` → `feedback_documenso_swap.md` for context.

## Stack

- **Documenso** (Remix + Hono + Postgres) — port 3000.
  - Custom image: `primkron/documenso:v2.10.1-primkron`
  - Source fork: <https://github.com/lrn131313/documenso-primkron> (AGPLv3 disclosure)
  - Modifications vs. upstream v2.10.1: Romanian locale, PrimKron branding/logo, RO default
- **Postgres 15** — Documenso's own DB (separate from Supabase). Stored on a Docker named volume.
- **Caddy** — reverse proxy, auto-issues + renews Let's Encrypt cert via HTTP-01.

All three run via `docker compose` from `/opt/documenso/` on the Droplet.

## Files in this dir (committed; deployed config matches)

- `docker-compose.yml` — service definitions (3 containers)
- `Caddyfile` — reverse-proxy config (auto-HTTPS for semneaza.primkron.ro)
- The actual `.env` lives ONLY on the Droplet at `/opt/documenso/.env` —
  values are also kept in `.env.local` of the CRM repo (gitignored).

## How it integrates with the CRM

```
CRM clicks "Trimite la semnare electronică"
   │
   ▼
api/submit-to-docuseal (Vercel, JWT-authed)
   │  render PDF via Chromium → upload to Documenso
   │  POST /api/v2/document/create + field/create-many + distribute
   ▼
Documenso fires email + creates signing URL ────► signer's inbox
   │
   ▼ (signer signs)
Documenso webhook → POST app.primkron.ro/api/docuseal-webhook (X-Documenso-Secret header)
   │
   ▼
CRM updates contracts.docuseal_status / status='signed'
   + mirrors signed PDF to Supabase Storage `contract-files/`
```

`/api/submit-to-docuseal` and `/api/docuseal-webhook` keep the legacy
DocuSeal endpoint names — internally they speak Documenso. The DB
columns `docuseal_*` on the `contracts` table also keep the old names
and store Documenso identifiers.

## First-time setup (done 2026-05-07; here as runbook)

1. Droplet provisioned via DO API: `Ubuntu 24.04, FRA1, s-1vcpu-1gb`.
2. Add A record `semneaza.primkron.ro → 138.68.109.191` on Cloudflare,
   **DNS only** (gray cloud) — Caddy needs HTTP-01 reach.
3. `apt install docker.io docker-compose-v2`, ufw 22/80/443 only.
4. Generate secrets:
   ```bash
   NEXTAUTH_SECRET=$(openssl rand -hex 32)
   NEXT_PRIVATE_ENCRYPTION_KEY=$(openssl rand -hex 32)
   NEXT_PRIVATE_ENCRYPTION_SECONDARY_KEY=$(openssl rand -hex 32)
   ```
5. Copy this dir's files to `/opt/documenso/`. Fill `.env` from `.env.local`.
6. Build the custom image **locally** (Droplet has 1 GB RAM, can't
   compile Documenso):
   ```bash
   git clone https://github.com/lrn131313/documenso-primkron
   cd documenso-primkron
   docker build -t primkron/documenso:v2.10.1-primkron -f docker/Dockerfile .
   docker save primkron/documenso:v2.10.1-primkron | gzip -1 | ssh root@138.68.109.191 "docker load"
   ```
7. `docker compose up -d` on the Droplet. First request issues TLS cert.
8. Generate signing certificate:
   ```bash
   ssh root@138.68.109.191
   docker exec -u root -e CERT_PASS="$CERT_PASS" documenso-documenso-1 sh -c '
     cd /tmp &&
     openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
       -keyout p.key -out c.crt \
       -subj "/C=RO/ST=Brasov/L=Brasov/O=PrimKron/CN=primkron.ro" &&
     openssl pkcs12 -export -out /app/certs/cert.p12 \
       -inkey p.key -in c.crt -passout env:CERT_PASS &&
     chown nodejs:nogroup /app/certs/cert.p12'
   docker compose restart documenso
   ```
9. Sign up admin user via UI → mark `emailVerified=NOW()` + `roles=ADMIN` in DB.
10. Insert API token (hash of plain SHA512) + Webhook row pointing at
    the CRM webhook URL. See `/tmp/documenso-secrets.env` (kept in
    `.env.local`) for the actual values.

## Day-2 ops

```bash
ssh root@138.68.109.191
cd /opt/documenso
docker compose ps                        # all 3 containers should be Up
docker compose logs documenso -f         # tail Documenso logs
docker compose logs caddy -f             # cert/HTTPS issues
docker compose pull && docker compose up -d   # only updates Postgres + Caddy

# Update Documenso (re-build + redeploy)
# 1. Update source in lrn131313/documenso-primkron
# 2. docker build → docker save | ssh load (locally, see Setup step 6)
# 3. ssh root@138.68.109.191 "cd /opt/documenso && docker compose up -d --force-recreate documenso"

# Backup Documenso DB (manual, weekly):
docker exec documenso-database-1 pg_dump -U documenso documenso \
  > documenso-$(date +%F).sql
```

## SMTP

Outbound mail goes through **Resend on port 2587**.

> ⚠️ **DigitalOcean blocks the standard SMTP ports (25/465/587).**
> Resend exposes `smtp.resend.com:2587` specifically for cloud providers
> with this restriction. Don't change `NEXT_PRIVATE_SMTP_PORT` away from 2587.

Resend API key (lives in `.env` on Droplet) is scoped `sending_access`
for `primkron.ro` only.

## Webhook secret rotation

If `DOCUMENSO_WEBHOOK_SECRET` is compromised:
1. Generate new value (`openssl rand -hex 32`)
2. Update Vercel env var `DOCUMENSO_WEBHOOK_SECRET` (production target)
3. Update DB row: `UPDATE "Webhook" SET secret = '<new>'` on the Droplet
4. Vercel auto-redeploys; Documenso picks up the change on next event

## Cost

**$6/lună** flat. Bandwidth 1 TB included. No backups, no snapshots, no
floating IP — kept lean. See `docs/infra/README.md` for the full cost
breakdown across all providers.

## When to re-evaluate

* If Documenso OOMs (1 GB RAM is tight under load): upgrade to
  `s-1vcpu-2gb` (+$6 = $12 total).
* If we move to multiple regions: switch from Droplet to a managed
  Kubernetes cluster (probably not worth it under €100/mo MRR).
