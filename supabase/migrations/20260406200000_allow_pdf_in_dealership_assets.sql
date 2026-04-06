-- Allow PDF uploads in dealership_assets bucket (for server-side PDF generation)
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'application/pdf']
WHERE id = 'dealership_assets';
