-- Migration: Create service_photos table + storage bucket for before/after photos
-- Date: 2026-03-12

-- =============================================================================
-- 1. TABLE: service_photos
-- =============================================================================

CREATE TABLE service_photos (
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

COMMENT ON TABLE service_photos IS 'Before/after photos attached to service orders, stored in Supabase Storage.';
COMMENT ON COLUMN service_photos.photo_type IS 'Either "before" or "after" — indicates when the photo was taken relative to service work.';
COMMENT ON COLUMN service_photos.storage_path IS 'Path within the service-photos bucket: {dealership_id}/{service_order_id}/{uuid}.{ext}';
COMMENT ON COLUMN service_photos.sort_order IS 'Display ordering within the same photo_type group.';

-- =============================================================================
-- 2. INDEXES
-- =============================================================================

-- Fast filtering by service order + photo type (before/after tabs)
CREATE INDEX idx_service_photos_order_type
  ON service_photos (service_order_id, photo_type);

-- RLS performance: dealership isolation lookups
CREATE INDEX idx_service_photos_dealership
  ON service_photos (dealership_id);

-- =============================================================================
-- 3. RLS POLICIES on service_photos
-- =============================================================================

ALTER TABLE service_photos ENABLE ROW LEVEL SECURITY;

-- SELECT: any member of the same dealership can view photos
CREATE POLICY "Dealership members can view their service photos"
  ON service_photos FOR SELECT
  USING (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- INSERT: members can only insert photos for their own dealership
CREATE POLICY "Dealership members can insert service photos"
  ON service_photos FOR INSERT
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- UPDATE: any member of the same dealership can update (description, sort_order)
CREATE POLICY "Dealership members can update service photos"
  ON service_photos FOR UPDATE
  USING (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- DELETE: any member of the same dealership can delete
CREATE POLICY "Dealership members can delete service photos"
  ON service_photos FOR DELETE
  USING (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- =============================================================================
-- 4. STORAGE BUCKET: service-photos
-- =============================================================================

-- Create private bucket with 5MB limit and image-only mime types
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'service-photos',
  'service-photos',
  false,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- 5. STORAGE RLS POLICIES
-- Path convention: {dealership_id}/{service_order_id}/{uuid}.{ext}
-- The first path segment is always the dealership_id, used for isolation.
-- =============================================================================

-- SELECT (download): user must belong to the dealership matching the first folder segment
-- Compare as text to avoid uuid cast errors on malformed paths
CREATE POLICY "Dealership members can download service photos"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'service-photos'
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

-- INSERT (upload): user must belong to the dealership matching the first folder segment
CREATE POLICY "Dealership members can upload service photos"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'service-photos'
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );

-- DELETE: only the uploader (owner) can delete from storage, aligned with table policy
CREATE POLICY "Photo uploader can delete service photos from storage"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'service-photos'
    AND auth.uid() = owner
    AND (SELECT dealership_id::text FROM profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
  );
