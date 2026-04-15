-- Add file_name + file_size columns to service_photos so the Fotografii tab
-- can render rows with the same "thumbnail + title + size + date" pattern
-- used by the Customer DocumentsTab (Fișiere încărcate).

ALTER TABLE service_photos
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS file_size bigint;

-- Backfill file_name from storage_path basename for existing rows.
UPDATE service_photos
SET file_name = split_part(storage_path, '/', array_length(string_to_array(storage_path, '/'), 1))
WHERE file_name IS NULL;
