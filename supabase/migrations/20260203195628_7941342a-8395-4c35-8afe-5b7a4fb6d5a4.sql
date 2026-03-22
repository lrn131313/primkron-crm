-- 1. Make car_images bucket public for direct image access
UPDATE storage.buckets 
SET public = true 
WHERE id = 'car_images';

-- 2. Allow anyone to view car images (public bucket)
CREATE POLICY "Anyone can view car images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'car_images');

-- 3. Authenticated users can upload to their dealership folder
CREATE POLICY "Users can upload car images to own dealership"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'car_images' AND
  (storage.foldername(name))[1] = (
    SELECT dealership_id::text FROM profiles WHERE id = auth.uid()
  )
);

-- 4. Users can update their own dealership's car images
CREATE POLICY "Users can update own dealership car images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'car_images' AND
  (storage.foldername(name))[1] = (
    SELECT dealership_id::text FROM profiles WHERE id = auth.uid()
  )
);

-- 5. Users can delete their own dealership's car images
CREATE POLICY "Users can delete own dealership car images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'car_images' AND
  (storage.foldername(name))[1] = (
    SELECT dealership_id::text FROM profiles WHERE id = auth.uid()
  )
);