-- Repair: create service_photos table + policies + storage bucket
-- Original migration 20260312100002 was marked applied but failed mid-execution

CREATE TABLE IF NOT EXISTS service_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_order_id uuid NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES auth.users(id),
  photo_type text NOT NULL CHECK (photo_type IN ('before', 'after')),
  storage_path text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_photos_order_type ON service_photos (service_order_id, photo_type);
CREATE INDEX IF NOT EXISTS idx_service_photos_dealership ON service_photos (dealership_id);

ALTER TABLE service_photos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Dealership members can view their service photos" ON service_photos;
CREATE POLICY "Dealership members can view their service photos"
  ON service_photos FOR SELECT
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Dealership members can insert service photos" ON service_photos;
CREATE POLICY "Dealership members can insert service photos"
  ON service_photos FOR INSERT
  WITH CHECK (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Dealership members can update service photos" ON service_photos;
CREATE POLICY "Dealership members can update service photos"
  ON service_photos FOR UPDATE
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()))
  WITH CHECK (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Dealership members can delete service photos" ON service_photos;
CREATE POLICY "Dealership members can delete service photos"
  ON service_photos FOR DELETE
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

-- Storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('service-photos', 'service-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Storage policies
DROP POLICY IF EXISTS "Dealership members can download service photos" ON storage.objects;
CREATE POLICY "Dealership members can download service photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'service-photos' AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Dealership members can upload service photos" ON storage.objects;
CREATE POLICY "Dealership members can upload service photos"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'service-photos' AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]);

DROP POLICY IF EXISTS "Photo uploader can delete service photos from storage" ON storage.objects;
CREATE POLICY "Photo uploader can delete service photos from storage"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'service-photos' AND auth.uid() = owner AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]);
