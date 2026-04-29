-- contract-files bucket — generic uploads attached to documents (CVCS, oferta, etc.)
-- Mirrors customer-files bucket: public, 25MB, broad MIME list
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contract-files',
  'contract-files',
  true,
  26214400,
  ARRAY[
    'image/jpeg','image/png','image/webp','image/heic','image/tiff','image/bmp',
    'application/pdf','application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv','text/plain','application/vnd.oasis.opendocument.text'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS — restrict by dealership folder path (folder layout: {dealership_id}/{contract_id}/{filename})
DROP POLICY IF EXISTS "Users can upload contract files" ON storage.objects;
CREATE POLICY "Users can upload contract files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'contract-files'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can view contract files" ON storage.objects;
CREATE POLICY "Users can view contract files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'contract-files'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can delete contract files" ON storage.objects;
CREATE POLICY "Users can delete contract files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'contract-files'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );
