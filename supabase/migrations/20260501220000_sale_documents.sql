-- Sale documents — uploaded files (non-contract) per sale.
-- Mirror of `customer_documents` (migrations 20260328100005 + 20260430100000):
-- private bucket, dealership-scoped RLS, storage_path as source of truth,
-- soft delete via `deleted_at`. Allows the Sale detail Documents tab to host
-- a "Fișiere încărcate" card identical to the Customer pattern.

CREATE TABLE IF NOT EXISTS public.sale_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_type TEXT,
  file_size INTEGER,
  description TEXT,
  uploaded_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sale_documents_sale
  ON public.sale_documents(sale_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sale_documents_dealership
  ON public.sale_documents(dealership_id);
CREATE INDEX IF NOT EXISTS idx_sale_documents_storage_path
  ON public.sale_documents(storage_path) WHERE deleted_at IS NULL;

ALTER TABLE public.sale_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY sale_documents_select
  ON public.sale_documents FOR SELECT
  TO authenticated
  USING (
    dealership_id = (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

CREATE POLICY sale_documents_insert
  ON public.sale_documents FOR INSERT
  TO authenticated
  WITH CHECK (
    dealership_id = (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

CREATE POLICY sale_documents_update
  ON public.sale_documents FOR UPDATE
  TO authenticated
  USING (
    dealership_id = (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id = (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

CREATE POLICY sale_documents_delete
  ON public.sale_documents FOR DELETE
  TO authenticated
  USING (
    dealership_id = (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- ── Storage: private bucket `sale-files` + dealership-scoped RLS ─────────────
-- Bucket inserted private from the start (no PUBLIC=true history to undo).

INSERT INTO storage.buckets (id, name, public)
VALUES ('sale-files', 'sale-files', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS sale_files_select ON storage.objects;
DROP POLICY IF EXISTS sale_files_insert ON storage.objects;
DROP POLICY IF EXISTS sale_files_update ON storage.objects;
DROP POLICY IF EXISTS sale_files_delete ON storage.objects;

-- Path format established by `useSaleDocuments.ts`:
--   `${dealership_id}/sales/${saleId}/<file>`
-- so `(storage.foldername(name))[1]` MUST equal the caller's dealership_id.
-- Don't reorder these segments without also updating the policies.
CREATE POLICY sale_files_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY sale_files_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY sale_files_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  )
  WITH CHECK (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY sale_files_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

NOTIFY pgrst, 'reload schema';
