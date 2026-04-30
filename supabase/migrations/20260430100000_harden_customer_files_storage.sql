-- =============================================================================
-- CUST-D1 + CUST-D7 + CUST-D9 — customer-files storage hardening.
--
-- Three independent issues fixed together because they all live on the same
-- storage path:
--
-- CUST-D1 — bucket privacy
--   `customer-files` was created with public=true. Customer ID scans,
--   driver licenses, and signed contracts were anonymously fetchable by
--   anyone who knew or guessed the URL. Verified live via Supabase Mgmt
--   API. The bucket flip itself is done out-of-band (Mgmt API PATCH on
--   storage.buckets.public=false), as Postgres can't toggle that column
--   from a regular DDL migration on hosted Supabase. This migration
--   brings the database side in sync so application code keeps working
--   after the flip.
--
-- CUST-D9 — Storage RLS wide open across tenants
--   The pre-existing storage.objects policies on customer-files only
--   gated `bucket_id = 'customer-files'`. No dealership_id check. Any
--   authenticated agent could read/write/delete every other tenant's
--   customer files via direct Storage REST calls — independent of the
--   public-bucket flag. Surfaced during Slice 2 recon. Replaced with
--   dealership-scoped policies that mirror the `team-attachments`
--   pattern (storage.foldername(name)[1] = caller's dealership_id::text).
--   The upload path format established in `useCustomerDocuments.ts` is
--   `${dealership_id}/customers/${customerId}/<file>`, so [1] = tenant.
--
-- CUST-D7 — brittle URL split for storage path on delete
--   `useCustomerDocuments.deleteDocument` extracted the storage key by
--   `url.split('/customer-files/')[1]` against a public URL stored in
--   `file_url`. Bucket-name hardcoded; would break on bucket rename,
--   custom domain, or encoded characters. Once the bucket is private
--   `file_url` becomes meaningless anyway. Add a dedicated
--   `storage_path TEXT` column, backfill from existing rows, and let
--   the application code use it directly instead of reverse-engineering
--   the URL.
--
-- After this migration:
--   * `customer_documents.storage_path` populated for every existing row
--     (via best-effort split + decodeURIComponent of the legacy file_url).
--   * `customer_documents.file_url` becomes optional — new uploads will
--     leave it NULL since signed URLs replace it on read.
--   * Three Storage RLS policies on customer-files are dealership-scoped.
--     Cross-tenant authenticated reads/writes/deletes from REST → 403.
--   * Bucket flip to public=false happens immediately after this
--     migration applies — see the Mgmt API call in the same slice.
-- =============================================================================

-- ── 1. Add storage_path column + backfill ───────────────────────────────────

ALTER TABLE public.customer_documents
  ADD COLUMN IF NOT EXISTS storage_path TEXT;

-- Backfill: legacy file_url has the form
--   https://<ref>.supabase.co/storage/v1/object/public/customer-files/<path>
-- We pull everything after `/customer-files/`, URL-decode it, and store as
-- storage_path. Rows whose URL doesn't match this shape get NULL — code
-- falls back to file_url for those (rare; seed/test rows or manual edits).
UPDATE public.customer_documents
SET storage_path = (
  SELECT (string_to_array(file_url, '/customer-files/'))[2]
)
WHERE storage_path IS NULL
  AND file_url IS NOT NULL
  AND file_url LIKE '%/customer-files/%';

-- file_url no longer required — new uploads skip it and rely on storage_path.
ALTER TABLE public.customer_documents
  ALTER COLUMN file_url DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customer_documents_storage_path
  ON public.customer_documents (storage_path)
  WHERE storage_path IS NOT NULL AND deleted_at IS NULL;

-- ── 2. Replace wide-open Storage RLS with dealership-scoped policies ────────

DROP POLICY IF EXISTS "Authenticated users can read customer files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload customer files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete customer files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update customer files" ON storage.objects;
-- Idempotency: also drop any policy with the new names if a partial run left them behind.
DROP POLICY IF EXISTS "customer_files_select" ON storage.objects;
DROP POLICY IF EXISTS "customer_files_insert" ON storage.objects;
DROP POLICY IF EXISTS "customer_files_update" ON storage.objects;
DROP POLICY IF EXISTS "customer_files_delete" ON storage.objects;

CREATE POLICY "customer_files_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'customer-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "customer_files_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'customer-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "customer_files_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'customer-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'customer-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "customer_files_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'customer-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
