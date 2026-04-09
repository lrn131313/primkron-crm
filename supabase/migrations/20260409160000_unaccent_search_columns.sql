-- =============================================================================
-- Phase 8: Diacritic-insensitive search via generated columns + pg_trgm
--
-- Adds lowercased, unaccented shadow columns for the text fields that users
-- search in comboboxes. Each shadow column is indexed with a pg_trgm GIN
-- index, making `ILIKE '%x%'` queries index-backed AND diacritic-insensitive.
--
-- Scope (restrained — don't index everything):
--   cars:
--     - make_search, model_search
--   customers:
--     - first_name_search, last_name_search, company_name_search
--
-- Excluded (rationale):
--   - cars.vin, cars.stock_number — alphanumeric only, zero diacritics
--   - customers.email, customers.phone — zero diacritics in practice
--   - customers.city, customers.county — not searched via combobox path
--
-- Client contract:
--   The client's `normalize(s)` helper MUST produce the same output as
--   `lower(immutable_unaccent(s))` for all Romanian diacritics. This is
--   enforced by `src/lib/__tests__/normalize-contract.test.ts`.
--
-- How to verify after apply:
--   1. Sanity check (should all return `t`):
--      SELECT lower(immutable_unaccent('Mureș'))      = 'mures';
--      SELECT lower(immutable_unaccent('Pătrașcu'))   = 'patrascu';
--      SELECT lower(immutable_unaccent('Ștefan Călin')) = 'stefan calin';
--
--   2. Index usage check:
--      EXPLAIN ANALYZE
--        SELECT id, last_name FROM customers
--        WHERE last_name_search ILIKE '%mur%';
--      Expect: `Bitmap Index Scan on customers_last_name_search_trgm_idx`.
--      If you see `Seq Scan`, the index isn't being used — investigate.
--
-- Rollback: see the commented block at the bottom of this file.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- Immutable wrapper — required because generated columns and functional
-- indexes can't call STABLE/VOLATILE functions. `unaccent()` is declared
-- STABLE in the extension, but its output only changes on PG upgrade (when
-- the rules file ships a new version). In practice, marking the wrapper
-- IMMUTABLE is the standard Postgres idiom and is safe for our purposes.
--
-- CAVEAT: If you ever upgrade PostgreSQL major version and the unaccent
-- rules file changes, existing index entries may become stale. Remediation:
-- REINDEX INDEX <name> after the upgrade. Add this to the upgrade runbook.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION immutable_unaccent(text)
RETURNS text
LANGUAGE SQL
IMMUTABLE PARALLEL SAFE STRICT
AS $$
  SELECT unaccent('unaccent', $1)
$$;

-- -----------------------------------------------------------------------------
-- cars
-- -----------------------------------------------------------------------------
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS make_search text
    GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(make, '')))) STORED,
  ADD COLUMN IF NOT EXISTS model_search text
    GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(model, '')))) STORED;

CREATE INDEX IF NOT EXISTS cars_make_search_trgm_idx
  ON cars USING gin (make_search gin_trgm_ops);
CREATE INDEX IF NOT EXISTS cars_model_search_trgm_idx
  ON cars USING gin (model_search gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- customers
-- -----------------------------------------------------------------------------
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS first_name_search text
    GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(first_name, '')))) STORED,
  ADD COLUMN IF NOT EXISTS last_name_search text
    GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(last_name, '')))) STORED,
  ADD COLUMN IF NOT EXISTS company_name_search text
    GENERATED ALWAYS AS (immutable_unaccent(lower(coalesce(company_name, '')))) STORED;

CREATE INDEX IF NOT EXISTS customers_first_name_search_trgm_idx
  ON customers USING gin (first_name_search gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_last_name_search_trgm_idx
  ON customers USING gin (last_name_search gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_company_name_search_trgm_idx
  ON customers USING gin (company_name_search gin_trgm_ops);

COMMIT;

-- =============================================================================
-- ROLLBACK (run manually if something goes wrong)
-- =============================================================================
-- BEGIN;
--   DROP INDEX IF EXISTS cars_make_search_trgm_idx;
--   DROP INDEX IF EXISTS cars_model_search_trgm_idx;
--   DROP INDEX IF EXISTS customers_first_name_search_trgm_idx;
--   DROP INDEX IF EXISTS customers_last_name_search_trgm_idx;
--   DROP INDEX IF EXISTS customers_company_name_search_trgm_idx;
--
--   ALTER TABLE cars
--     DROP COLUMN IF EXISTS make_search,
--     DROP COLUMN IF EXISTS model_search;
--
--   ALTER TABLE customers
--     DROP COLUMN IF EXISTS first_name_search,
--     DROP COLUMN IF EXISTS last_name_search,
--     DROP COLUMN IF EXISTS company_name_search;
--
--   DROP FUNCTION IF EXISTS immutable_unaccent(text);
-- COMMIT;
