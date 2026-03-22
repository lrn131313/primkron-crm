-- Fix: task-attachments storage policies lack dealership isolation
-- Old policies only checked auth.role() = 'authenticated', allowing cross-dealership access.
-- New policies enforce folder-path isolation: first path segment must match user's dealership_id.

-- Drop old permissive storage policies
DROP POLICY IF EXISTS "Authenticated users can read task attachments" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload task attachments" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own task attachments" ON storage.objects;

-- New isolated storage policies
CREATE POLICY "Dealership members can read task attachments"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'task-attachments'
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

CREATE POLICY "Dealership members can upload task attachments"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'task-attachments'
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

CREATE POLICY "Dealership members can delete task attachments"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'task-attachments'
    AND auth.uid() = owner
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );
