-- Aliniere "uploaded files" la hard-delete pe toate modulele.
--
-- Decizie produs (2026-05-01): tabela `*_documents` nu mai face soft-delete.
-- Justificare:
--   * `activity_log` deja înregistrează "fișier urcat" + "fișier șters" cu
--     user, timestamp, metadata — audit trail-ul există deja acolo.
--   * Niciun UI Recycle Bin / restore nu există; soft-delete-ul actual e
--     dead weight (rândurile soft-deleted sunt invizibile userului).
--   * Storage object e deja hard-deleted la `delete` din UI (GDPR), deci
--     restore nu e oricum posibil.
--   * `useCarDocuments`, `useServiceDocuments`, `useContractFiles`,
--     `useTaskAttachments`, `useServicePhotos` deja fac hard-delete —
--     `customer_documents` + `sale_documents` erau outliers.
--
-- Scop migrare:
--   1) Purge rândurile deja soft-deleted din customer_documents (file-ul
--      lor a fost hard-deleted la delete time prin storage.remove,
--      rândul e doar metadata orfană).
--   2) sale_documents: tocmai creat azi — n-are rânduri soft-deleted
--      semnificative, dar facem `WHERE deleted_at IS NOT NULL` pentru
--      idempotență.
--   3) Drop `deleted_at` column + indexele asociate.

DELETE FROM public.customer_documents WHERE deleted_at IS NOT NULL;
DELETE FROM public.sale_documents WHERE deleted_at IS NOT NULL;

DROP INDEX IF EXISTS public.idx_customer_documents_customer;
DROP INDEX IF EXISTS public.idx_customer_documents_storage_path;
DROP INDEX IF EXISTS public.idx_sale_documents_sale;
DROP INDEX IF EXISTS public.idx_sale_documents_storage_path;

ALTER TABLE public.customer_documents DROP COLUMN IF EXISTS deleted_at;
ALTER TABLE public.sale_documents DROP COLUMN IF EXISTS deleted_at;

-- Re-create indexes without the `WHERE deleted_at IS NULL` filter.
CREATE INDEX IF NOT EXISTS idx_customer_documents_customer
  ON public.customer_documents(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_documents_storage_path
  ON public.customer_documents(storage_path);
CREATE INDEX IF NOT EXISTS idx_sale_documents_sale
  ON public.sale_documents(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_documents_storage_path
  ON public.sale_documents(storage_path);

NOTIFY pgrst, 'reload schema';
