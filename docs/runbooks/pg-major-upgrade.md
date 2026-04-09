# PostgreSQL Major Version Upgrade Runbook

**Status:** DRAFT — untested against a real upgrade. Treat as a starting point; verify every step on a Supabase branch before trusting this at 2 a.m.

**When to use:** Supabase dashboard offers a new PG major version (e.g. PG15 → PG16). **Not** for minor bumps — those are automatic.

**Expected downtime:** 5–15 minutes. Schedule at lowest-traffic time.

**The primary risk this runbook mitigates:** `unaccent.rules` and/or OS collation (glibc/ICU) shipped with the new PG version may differ from the old one. If that happens:

- Stored values in `*_search` generated columns drift from fresh normalization → diacritic search returns wrong results silently.
- B-Tree indexes on `text` columns using default collation become inconsistent → ORDER BY / range queries return wrong results silently.

Neither is fixed by `REINDEX` alone. Both need explicit remediation. This runbook covers both.

---

## Pre-upgrade (a few days before)

- [ ] Check Supabase dashboard → Database → Infrastructure for upgrade availability and target version.
- [ ] Read release notes for every intermediate major version. Focus on: extension compatibility, breaking SQL changes, `unaccent` rule updates, collation changes.
- [ ] Verify our extensions ship in the target version:
  ```sql
  SELECT extname, extversion FROM pg_extension
   WHERE extname IN ('unaccent', 'pg_trgm', 'pgcrypto', 'uuid-ossp', 'pg_cron', 'pg_net', 'vector');
  ```
- [ ] Trigger a manual Supabase backup the day before. Confirm it completed.
- [ ] Baseline: run `npx vitest run` on dev and smoke-test combobox search with `Mureș`, `Ștefan`, `Pătrașcu` — this is your "works today" reference.
- [ ] Announce maintenance window to dealerships.

## Upgrade execution

1. Enable maintenance mode in the app (banner: "Upgrade în curs, revenim în ~15 min").
2. Trigger the upgrade from Supabase dashboard → Database → Infrastructure → Upgrade.
3. Wait for Supabase to report "upgrade complete". Do NOT touch the database during this.
4. Run the **post-upgrade hygiene block** below.
5. Run the **verification queries** below. If any fail, jump to **remediation**.
6. Application smoke test. Only then disable maintenance mode.

## Post-upgrade hygiene (always run, regardless of verify results)

`pg_upgrade` does NOT migrate planner statistics and does NOT update extension SQL definitions. Skipping this step causes false alarms in verification and real query plan regressions after traffic resumes.

From a shell (not SQL Editor) against the upgraded database:
```bash
# Rebuild all planner statistics in stages (fast rough stats first, then precise)
PGPASSWORD=... vacuumdb --host=... --username=postgres --all --analyze-in-stages
```

Then in SQL Editor:
```sql
ALTER EXTENSION unaccent UPDATE;
ALTER EXTENSION pg_trgm UPDATE;
ALTER EXTENSION pgcrypto UPDATE;
-- Add any other extensions listed in the pre-upgrade check
```

## Verification (read-only queries)

Run these in order. All must pass before reopening traffic.

### 1. Romanian diacritic sanity

Matches the column generation order (`immutable_unaccent(lower(X))`, not the reverse — they differ for locale-sensitive characters).

```sql
SELECT
  immutable_unaccent(lower('Mureș'))       = 'mures'        AS ok_mures,
  immutable_unaccent(lower('Pătrașcu'))    = 'patrascu'     AS ok_patrascu,
  immutable_unaccent(lower('Ștefan Călin')) = 'stefan calin' AS ok_stefan_calin;
```
All three columns must be `t`. If any returns `f` → `unaccent.rules` changed. Go to **Remediation A**.

### 2. Stored `*_search` values match fresh normalization

```sql
SELECT 'customers.first_name_search'   AS col, count(*) AS mismatched
  FROM customers
 WHERE first_name_search IS DISTINCT FROM immutable_unaccent(lower(coalesce(first_name, '')))
UNION ALL
SELECT 'customers.last_name_search',    count(*)
  FROM customers
 WHERE last_name_search IS DISTINCT FROM immutable_unaccent(lower(coalesce(last_name, '')))
UNION ALL
SELECT 'customers.company_name_search', count(*)
  FROM customers
 WHERE company_name_search IS DISTINCT FROM immutable_unaccent(lower(coalesce(company_name, '')))
UNION ALL
SELECT 'cars.make_search',              count(*)
  FROM cars
 WHERE make_search IS DISTINCT FROM immutable_unaccent(lower(coalesce(make, '')))
UNION ALL
SELECT 'cars.model_search',             count(*)
  FROM cars
 WHERE model_search IS DISTINCT FROM immutable_unaccent(lower(coalesce(model, '')));
```
Every row must show `mismatched = 0`. Any non-zero → **Remediation A**.

### 3. Collation version drift (classic sibling to unaccent drift)

```sql
SELECT pg_describe_object(refclassid, refobjid, refobjsubid) AS collation,
       pg_describe_object(classid, objid, objsubid)          AS dependent_object
  FROM pg_depend d
  JOIN pg_collation c
    ON d.refclassid = 'pg_collation'::regclass
   AND d.refobjid   = c.oid
 WHERE c.collversion IS DISTINCT FROM pg_collation_actual_version(c.oid);
```
Must return zero rows. Any row → **Remediation B**.

### 4. Trigram indexes valid and used

```sql
-- Validity
SELECT c.relname, i.indisvalid
  FROM pg_index i
  JOIN pg_class c ON c.oid = i.indexrelid
 WHERE c.relname IN (
   'customers_first_name_search_trgm_idx',
   'customers_last_name_search_trgm_idx',
   'customers_company_name_search_trgm_idx',
   'cars_make_search_trgm_idx',
   'cars_model_search_trgm_idx'
 );
-- All indisvalid must be true

-- Plan check (4+ character pattern to guarantee trigram usage)
EXPLAIN ANALYZE
  SELECT id FROM customers WHERE last_name_search ILIKE '%mure%' LIMIT 20;
-- Expect: Bitmap Index Scan on customers_last_name_search_trgm_idx.
-- On a nearly-empty dev DB the planner may prefer Seq Scan — that's a
-- false alarm, not a failure. Check prod or force the plan with
-- SET enable_seqscan = off; EXPLAIN ...; RESET enable_seqscan;
```

### 5. Application smoke test

- Log in, open a combobox that searches customers.
- Type `mur` → must return customers with `Mureș` / `Mures`.
- Type `pat` → must return `Pătrașcu`.
- Browser console: zero errors.
- Locally: `npx vitest run src/lib/__tests__/normalize-contract.test.ts` against the upgraded DB must pass.

If everything above is green → disable maintenance mode → monitor Sentry for ~1 hour.

---

## Remediation

### Remediation A — `unaccent.rules` drift

`REINDEX` alone is **not** sufficient: the stored values on disk are stale, and the index is built from those stale values. We need to force a physical recomputation of every `*_search` column.

The safest mechanism is `DROP COLUMN` + `ADD COLUMN` with the same generation expression. That:
- Guarantees each row re-evaluates the expression against the new `unaccent.rules` (no reliance on UPDATE optimizer edge cases).
- Is one transaction per column, so failure doesn't leave the DB in a weird half-migrated state.
- Takes `ACCESS EXCLUSIVE` on the table for the duration — fine during a maintenance window.

**Before running this block**, confirm no application views, functions, or FKs reference the `*_search` columns:
```sql
SELECT DISTINCT n.nspname, c.relname, c.relkind
  FROM pg_depend d
  JOIN pg_class c ON c.oid = d.refobjid
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE d.refobjid IN (
   'public.customers'::regclass,
   'public.cars'::regclass
 )
   AND d.deptype = 'n';
-- Expect only the trigram indexes — no views, no functions, no FKs.
```
If something else references these columns, STOP and handle it manually — the `DROP COLUMN` below would fail loudly without `CASCADE` (this is intentional).

**The remediation block:**

```sql
BEGIN;

-- Suppress user-defined triggers (updated_at, audit, realtime publication,
-- etc.) so this operation doesn't produce a mass "rows edited" event.
SET LOCAL session_replication_role = replica;

-- customers.first_name_search
DROP INDEX IF EXISTS customers_first_name_search_trgm_idx;
ALTER TABLE customers DROP COLUMN first_name_search;
ALTER TABLE customers ADD COLUMN first_name_search text
  GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(first_name, '')))) STORED;
CREATE INDEX customers_first_name_search_trgm_idx
  ON customers USING gin (first_name_search gin_trgm_ops);

-- customers.last_name_search
DROP INDEX IF EXISTS customers_last_name_search_trgm_idx;
ALTER TABLE customers DROP COLUMN last_name_search;
ALTER TABLE customers ADD COLUMN last_name_search text
  GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(last_name, '')))) STORED;
CREATE INDEX customers_last_name_search_trgm_idx
  ON customers USING gin (last_name_search gin_trgm_ops);

-- customers.company_name_search
DROP INDEX IF EXISTS customers_company_name_search_trgm_idx;
ALTER TABLE customers DROP COLUMN company_name_search;
ALTER TABLE customers ADD COLUMN company_name_search text
  GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(company_name, '')))) STORED;
CREATE INDEX customers_company_name_search_trgm_idx
  ON customers USING gin (company_name_search gin_trgm_ops);

-- cars.make_search
DROP INDEX IF EXISTS cars_make_search_trgm_idx;
ALTER TABLE cars DROP COLUMN make_search;
ALTER TABLE cars ADD COLUMN make_search text
  GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(make, '')))) STORED;
CREATE INDEX cars_make_search_trgm_idx
  ON cars USING gin (make_search gin_trgm_ops);

-- cars.model_search
DROP INDEX IF EXISTS cars_model_search_trgm_idx;
ALTER TABLE cars DROP COLUMN model_search;
ALTER TABLE cars ADD COLUMN model_search text
  GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(model, '')))) STORED;
CREATE INDEX cars_model_search_trgm_idx
  ON cars USING gin (model_search gin_trgm_ops);

ANALYZE customers;
ANALYZE cars;

COMMIT;
```

After COMMIT, run as separate statements (VACUUM cannot be inside a transaction):
```sql
VACUUM (ANALYZE) customers;
VACUUM (ANALYZE) cars;
```

Then **re-run verification step 2** — all rows must now report `mismatched = 0`.

> **When adding a new `*_search` column in the future:** append a matching block here (DROP INDEX / DROP COLUMN / ADD COLUMN with the same generation expression / CREATE INDEX) so this remediation stays complete. A linter for this would be nice; until then it's on whoever writes the migration.

### Remediation B — Collation version drift

If verify step 3 returned rows, OS collation (glibc/ICU) shipped with the new PG version produces different sort orders than the old one. B-Tree indexes on text columns are now potentially corrupt.

```sql
-- Refresh collation version markers
ALTER DATABASE postgres REFRESH COLLATION VERSION;

-- Rebuild all affected indexes. For each text-column B-Tree index on a
-- user table, REINDEX it. On a moderate Supabase project this is fast.
REINDEX DATABASE postgres;
```

`REINDEX DATABASE` is a blunt hammer but correct and easy to reason about at 2 a.m. If it takes too long and you need targeted rebuilds, use the query from PG docs to list only collation-affected indexes and REINDEX those.

After REINDEX completes, re-run verify step 3 — it must return zero rows.

### Remediation C — Full rollback (catastrophic only)

Supabase upgrades are effectively one-way. Rollback means restoring the pre-upgrade backup and losing all writes made in the upgrade window. Only use if the app is completely broken and neither A nor B fixes it.

1. Supabase dashboard → Database → Backups → restore yesterday's backup.
2. Accept data loss for the upgrade window.
3. File a post-mortem and update this runbook.

---

## Why this runbook exists

Phase 8 of the combobox search work (2026-04-09) introduced `*_search` generated columns using `immutable_unaccent()` — a `IMMUTABLE` wrapper around the `STABLE` `unaccent` extension. This is a known anti-pattern: wrapping STABLE as IMMUTABLE satisfies PG's indexing constraints but creates a silent-corruption risk if the underlying `unaccent.rules` ever change. Collation drift is the same class of problem, more widely documented.

Neither risk is active today, and for Romanian diacritics specifically `unaccent.rules` has been stable for years. But when a major version upgrade eventually happens, both risks need to be checked and fixed before traffic resumes. That's what this runbook is for.

The remediation approach here is deliberately low-tech: explicit, hardcoded `DROP COLUMN` + `ADD COLUMN` per column, no dynamic SQL, no cursors, no batching. At 2 a.m. an operator needs to read what will run, not debug it. When we add the 6th or 7th `*_search` column, maintaining this file is ~10 lines of copy-paste — much less painful than maintaining a clever auto-discovery script that has to be audited every time.
