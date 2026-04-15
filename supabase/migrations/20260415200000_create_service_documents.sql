-- Service order documents: arbitrary files attached to a service_order.
-- Mirrors customer_documents / car_documents pattern.

CREATE TABLE IF NOT EXISTS public.service_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id  uuid NOT NULL REFERENCES public.service_orders(id) ON DELETE CASCADE,
  dealership_id     uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  file_name         text NOT NULL,
  file_url          text NOT NULL,
  file_type         text,
  file_size         integer,
  description       text,
  uploaded_by       uuid REFERENCES public.profiles(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);

CREATE INDEX IF NOT EXISTS idx_service_documents_service_order
  ON public.service_documents (service_order_id)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_service_documents_dealership
  ON public.service_documents (dealership_id);

ALTER TABLE public.service_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own dealership service documents" ON public.service_documents;
CREATE POLICY "Users can view own dealership service documents"
  ON public.service_documents FOR SELECT
  USING (
    dealership_id = (SELECT profiles.dealership_id FROM public.profiles WHERE profiles.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert service documents for own dealership" ON public.service_documents;
CREATE POLICY "Users can insert service documents for own dealership"
  ON public.service_documents FOR INSERT
  WITH CHECK (
    dealership_id = (SELECT profiles.dealership_id FROM public.profiles WHERE profiles.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can update own dealership service documents" ON public.service_documents;
CREATE POLICY "Users can update own dealership service documents"
  ON public.service_documents FOR UPDATE
  USING (
    dealership_id = (SELECT profiles.dealership_id FROM public.profiles WHERE profiles.id = auth.uid())
  )
  WITH CHECK (
    dealership_id = (SELECT profiles.dealership_id FROM public.profiles WHERE profiles.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete own dealership service documents" ON public.service_documents;
CREATE POLICY "Users can delete own dealership service documents"
  ON public.service_documents FOR DELETE
  USING (
    dealership_id = (SELECT profiles.dealership_id FROM public.profiles WHERE profiles.id = auth.uid())
  );

-- Storage bucket for service-related files (invoices, contracts, manuals, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('service-files', 'service-files', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: dealership-scoped by path prefix (first folder = dealership_id)
DROP POLICY IF EXISTS "service-files dealership read" ON storage.objects;
CREATE POLICY "service-files dealership read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "service-files dealership insert" ON storage.objects;
CREATE POLICY "service-files dealership insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "service-files dealership delete" ON storage.objects;
CREATE POLICY "service-files dealership delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );
