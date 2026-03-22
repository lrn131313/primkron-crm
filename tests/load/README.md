# k6 Load Tests — CRM Primkron

Load tests for the Supabase REST API used by the CRM frontend.

## Prerequisites

1. **Install k6** — https://k6.io/docs/get-started/installation/
   ```bash
   # Windows (winget)
   winget install k6

   # macOS
   brew install k6

   # Linux (Debian/Ubuntu)
   sudo gpg -k
   sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg \
     --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D68
   echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" \
     | sudo tee /etc/apt/sources.list.d/k6.list
   sudo apt-get update && sudo apt-get install k6
   ```

2. **Environment variables** — you need:
   - `SUPABASE_URL` — your Supabase project URL
   - `SUPABASE_KEY` — the **anon** public key (not the service role key)
   - `DEALERSHIP_ID` — UUID of the dealership to test against
   - `TEST_EMAIL` — email of a test user account
   - `TEST_PASSWORD` — password for the test user

## Running

### Smoke test (10 VUs, 30 seconds)

Quick health check — login, dashboard stats, cars list, customers list.

```bash
k6 run tests/load/smoke.js \
  --env SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --env SUPABASE_KEY=your-anon-key \
  --env DEALERSHIP_ID=your-dealership-uuid \
  --env TEST_EMAIL=test@example.com \
  --env TEST_PASSWORD=testpass123
```

### Full load test (50 VUs, 5 min ramp)

Tests all API endpoints: auth, customers CRUD, cars CRUD, pipeline, test drives,
contracts, service orders, tasks, calendar, reports (RPCs), notifications, settings.

```bash
k6 run tests/load/full.js \
  --env SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --env SUPABASE_KEY=your-anon-key \
  --env DEALERSHIP_ID=your-dealership-uuid \
  --env TEST_EMAIL=test@example.com \
  --env TEST_PASSWORD=testpass123
```

### With HTML report output

```bash
k6 run tests/load/full.js \
  --env SUPABASE_URL=... \
  --env SUPABASE_KEY=... \
  --env DEALERSHIP_ID=... \
  --env TEST_EMAIL=... \
  --env TEST_PASSWORD=... \
  --out json=tests/reports/load-results.json
```

## Thresholds

| Metric | Target |
|--------|--------|
| `http_req_duration` p95 | < 500ms |
| `http_req_duration` p99 | < 2000ms |
| `http_req_failed` | < 1% |
| `reports_duration` p95 | < 2000ms (heavy RPCs) |

## Test data cleanup

Both test scripts clean up after themselves:
- **smoke.js** — read-only except login, no cleanup needed
- **full.js** — creates entities prefixed with `K6` and deletes/soft-deletes them in teardown

## File structure

```
tests/load/
  config.js   — shared config (URLs, helpers, thresholds)
  smoke.js    — quick smoke test (10 VUs, 30s)
  full.js     — full load test (50 VUs, 5min ramp)
  README.md   — this file
```
