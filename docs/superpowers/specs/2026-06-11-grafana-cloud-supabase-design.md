# Grafana Cloud + Supabase Metrics — Design (faza „doar DB")

- **Date:** 2026-06-11
- **Status:** Approved (user: „tu decizi absolut tot") — scope ales: doar Supabase DB; alertarea rămâne în Better Stack.
- **Completes:** the deferred "Option B" from `docs/infra/monitoring.md` and the "Grafana — metrici detaliate · Recomandat" row in the admin Monitorizare externă card.

## Decizii

1. **Scope faza 1:** doar Supabase Metrics API (verificat live: HTTP 200, ~2.385 serii — CPU, conexiuni, IO, WAL, pgbouncer; încape în limita free de 10k serii activi, retenție 14 zile). FĂRĂ agenți pe droplets (faza 2, doar la nevoie), FĂRĂ Vercel Drains (cere plan Pro).
2. **Alertare:** rămâne exclusiv în Better Stack. Grafana = dashboard-uri de forensics, intri când vrei să înțelegi „de ce". Evităm dependența de Grafana IRM (plătit, post-OnCall-OSS).
3. **Credențial:** cheie secretă DEDICATĂ `grafana_metrics` (sb_secret, api-key id `c57010a0-…`), creată prin Management API `POST /v1/projects/{ref}/api-keys` — verificată pe endpoint (200). Stocată în `.env.local` ca `SUPABASE_GRAFANA_METRICS_KEY`; valoarea intră doar în credential store-ul Grafana Cloud (lipită de operator în UI). Cheia master service_role NU părăsește proiectul; cheia dedicată e rotabilă/revocabilă independent.
4. **Embed în admin:** NU. Dashboard-urile publice Grafana = URL neautentificat; rămânem pe deep-link (consecvent cu decizia de la monitor-widgets).

## Setup (diviziune)

- **Operator (~10-15 min, ghidat):** cont Grafana Cloud free, stack regiune EU → Connections → „Metrics Endpoint" scrape job: URL `https://rlimecnytanppzmgbtlp.supabase.co/customer/v1/privileged/metrics`, Basic auth `service_role` / `SUPABASE_GRAFANA_METRICS_KEY`, interval 60s → test → save. Import dashboard-ul oficial `supabase/supabase-grafana` (paste JSON) pe datasource-ul Prometheus al stack-ului.
- **Cod (după ce stack-ul e viu; slice mic):** adaugă Grafana (URL-ul stack-ului `https://<stack>.grafana.net`) în `DEEP_LINKS` grup `operational` (apare în „Alte console" pe Monitorizare, owner-only); rândul „Grafana — metrici detaliate" din `AdminSystemStatus` trece la `health="ok"` / „Activ" cu copy actualizat; `docs/infra/monitoring.md` marchează Grafana ca LIVE. Teste: registry testul existent prinde forma; tsc + biome + vitest verzi. Merge doar la cerere explicită.

## Verificare

Dashboard-ul arată date reale (CPU/conexiuni populate) la ~2 min după scrape job; link-ul din admin deschide stack-ul; verificarea standard pe slice-ul de cod.
