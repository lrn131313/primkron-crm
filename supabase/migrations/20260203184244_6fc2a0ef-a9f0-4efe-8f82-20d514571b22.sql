-- Bucket privat pentru semnături
INSERT INTO storage.buckets (id, name, public)
VALUES ('dealership_signatures', 'dealership_signatures', false);

-- RLS Policy: Membrii dealership-ului pot vedea semnăturile proprii
CREATE POLICY "Dealers see own signatures"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'dealership_signatures' 
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
);

-- RLS Policy: Doar owner-ii pot încărca semnături
CREATE POLICY "Owners upload signatures"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'dealership_signatures'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- RLS Policy: Doar owner-ii pot șterge semnături
CREATE POLICY "Owners delete signatures"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'dealership_signatures'
  AND (storage.foldername(name))[1]::uuid = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);