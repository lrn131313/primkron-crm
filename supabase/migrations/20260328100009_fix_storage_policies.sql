-- Storage policies for customer-files bucket
-- Allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload customer files"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'customer-files');

-- Allow authenticated users to read files
CREATE POLICY "Authenticated users can read customer files"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'customer-files');

-- Allow authenticated users to delete their files
CREATE POLICY "Authenticated users can delete customer files"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'customer-files');
