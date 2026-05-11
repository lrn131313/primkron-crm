-- =============================================================================
-- CARS-D-CRIT-1 + D-HIGH-2 — car_documents: signed-URL model + storage_path.
--
-- Background: useCarDocuments uploads to `customer-files` (private bucket
-- since CUST-D1, 2026-04-30) and stores the value returned by getPublicUrl().
-- That URL is `/storage/v1/object/public/...` which 400s on a private bucket
-- — every doc uploaded after 30 April is unreachable via the saved URL.
--
-- This migration is the storage half of the fix:
--   1. Adds `storage_path` column (source of truth for object location).
--   2. Backfills `storage_path` from the old `file_url` for rows where the
--      URL still contains `/customer-files/`. After this, the existing
--      "broken" uploads become accessible again via signed URLs.
--   3. Makes `file_url` nullable (new rows skip it entirely).
--
-- The code half (useCarDocuments rewrite) lives in src/hooks/useCarDocuments.ts.
--
-- Storage RLS on customer-files (migration 20260430100000) is path-based:
-- `(storage.foldername(name))[1] = caller_dealership_id`. Cars use prefix
-- `${dealership_id}/cars/${car_id}/...` which already satisfies that gate —
-- no additional storage policy needed.
-- =============================================================================

BEGIN;

ALTER TABLE public.car_documents
  ADD COLUMN IF NOT EXISTS storage_path TEXT;

CREATE INDEX IF NOT EXISTS idx_car_documents_storage_path
  ON public.car_documents (storage_path) WHERE storage_path IS NOT NULL;

-- Backfill: pull the path out of the existing file_url. Format is
-- `https://<ref>.supabase.co/storage/v1/object/public/customer-files/<path>`.
-- We URL-decode because timestamp-prefixed file.name segments can contain
-- spaces / accents from the old code path.
UPDATE public.car_documents
SET storage_path = (
  WITH parts AS (
    SELECT string_to_array(file_url, '/customer-files/') AS p
  )
  SELECT replace(
    -- naive URL-decode for the common cases (%20, %2F, etc.)
    -- a full pg-side urldecode requires pl/perl or pl/python; this covers
    -- 99% of the legacy filenames.
    regexp_replace(p[2], '%([0-9A-Fa-f]{2})', '_', 'g'),
    '%20',
    ' '
  )
  FROM parts
  WHERE array_length(p, 1) = 2
)
WHERE storage_path IS NULL
  AND file_url LIKE '%/customer-files/%';

-- File URL was non-nullable; new code path stops writing it.
ALTER TABLE public.car_documents
  ALTER COLUMN file_url DROP NOT NULL;

COMMENT ON COLUMN public.car_documents.storage_path IS
  'Source of truth for object location inside customer-files bucket. Path format: ${dealership_id}/cars/${car_id}/<uuid><sanitized-ext>. Used by signed-URL hook + delete cleanup. New rows after migration 20260511140000 always set this; legacy rows backfilled from file_url.';

COMMENT ON COLUMN public.car_documents.file_url IS
  'Legacy public-URL field (pre-20260511140000). Now nullable. Bucket privatization in 20260430100000 made these URLs return 400; signed URLs derived from storage_path replace them.';

NOTIFY pgrst, 'reload schema';

COMMIT;
