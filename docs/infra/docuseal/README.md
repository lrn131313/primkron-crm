# DocuSeal — self-hosted e-signature for PrimKron

Public host: `https://semneaza.primkron.ro`
DigitalOcean Droplet: `docuseal-prod` (FRA1, s-1vcpu-1gb, $6/mo)
Public IP: `138.68.109.191`

## Stack

- **DocuSeal** — Rails app, port 3000, SQLite at `/data/docuseal.sqlite3` on a Docker volume.
- **Caddy** — reverse proxy, auto-issues + renews Let's Encrypt cert via HTTP-01.

Both run via `docker compose` from `/opt/docuseal/` on the Droplet.

## Files

- `docker-compose.yml` — service definitions
- `Caddyfile` — Caddy reverse-proxy config (auto-HTTPS)
- `.env.example` — env template; the real `.env` lives on the Droplet

## First-time setup (already done 2026-05-05)

1. Create Droplet via DO API (Ubuntu 24.04, FRA1, $6 size).
2. Open ufw 22/80/443 only; enable fail2ban + unattended-upgrades.
3. Install Docker CE + Compose plugin from Docker's official repo.
4. Add A record `semneaza.primkron.ro → 138.68.109.191` on Cloudflare,
   **DNS only** (gray cloud) — Caddy needs HTTP-01 reach.
5. Copy `docker-compose.yml` + `Caddyfile` to `/opt/docuseal/`.
6. Create `/opt/docuseal/.env` with `DOCUSEAL_HOST`, `SECRET_KEY_BASE`,
   `SMTP_PASSWORD`.
7. `docker compose up -d` — Caddy issues the cert on first request.

## Day-2 ops

```bash
ssh root@138.68.109.191
cd /opt/docuseal
docker compose ps        # both should be Up
docker compose logs -f   # tail logs
docker compose pull && docker compose up -d   # update DocuSeal/Caddy

# Backups (manual, weekly):
docker run --rm -v docuseal_docuseal_data:/data -v $(pwd):/backup alpine \
  tar czf /backup/docuseal-$(date +%F).tar.gz -C / data
```

## SMTP

Outbound mail goes through Resend (`smtp.resend.com:587`, STARTTLS).
The API key in `SMTP_PASSWORD` is scoped `sending_access` for
`primkron.ro` only — created 2026-05-05, named "DocuSeal SMTP".

## Cost

`$6/month` flat. Bandwidth 1 TB included. No backups, no snapshots, no
floating IP — kept lean.
