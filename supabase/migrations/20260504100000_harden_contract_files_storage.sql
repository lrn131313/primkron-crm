-- =============================================================================
-- D-S1 — contract-files bucket privacy + RLS parity
--
-- The `contract-files` bucket was created in `20260429220000` with
-- `public = true`. `useContractFiles.publicUrl()` exposed every uploaded
-- contract attachment (CNP/IBAN/ID-uri pe acte încărcate) via permanent
-- public URLs, bypassing the (otherwise correct) folder-scoped Storage RLS.
--
-- This mirrors the customer-files hardening from `20260430100000` (CUST-D1).
-- Differences from customer-files:
--   * `contract_attachments.storage_path` already NOT NULL since
--     `20260310010000` — no backfill column needed.
--   * Storage RLS already dealership-scoped via
--     `(storage.foldername(name))[1] = profile.dealership_id::text` in
--     `20260429220000:23-52` — no policy rewrite needed here.
--
-- After this migration:
--   * `storage.buckets.public = false` for `contract-files` — anonymous
--     URL fetches stop working immediately. Application code must use
--     `createSignedUrl` (1h TTL) for download links going forward.
--   * `useContractFiles.publicUrl()` removed; replaced by
--     `useContractFileSignedUrl(file)` that mirrors the customer pattern.
-- =============================================================================

-- Flip bucket private. UPDATE on storage.buckets works on hosted Supabase
-- when the migration runs as the migration role; if that's blocked in the
-- current environment, the same flip is also performed out-of-band via the
-- Supabase Management API (`PATCH /storage/v1/bucket/contract-files`).
UPDATE storage.buckets
SET public = false
WHERE id = 'contract-files';

NOTIFY pgrst, 'reload schema';
