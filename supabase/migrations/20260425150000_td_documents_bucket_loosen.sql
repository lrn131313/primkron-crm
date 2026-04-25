-- ============================================================
-- Test Drive: align test-drive-documents bucket config with
-- the client uploader (TestDriveDocuments.tsx).
--
-- Before: bucket capped at 10MB and only allowed pdf/jpeg/png/webp.
-- Client capped at 25MB and accepted .pdf .docx .doc .jpg .jpeg .png .webp.
-- That mismatch caused legitimate uploads (DOCX contracts, large photos) to
-- fail at the storage layer with a confusing 415/413 instead of a friendly
-- client-side rejection.
-- ============================================================

UPDATE storage.buckets
SET
  file_size_limit = 26214400,  -- 25MB
  allowed_mime_types = ARRAY[
    'application/pdf',
    'application/msword',                -- .doc
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', -- .docx
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
WHERE id = 'test-drive-documents';
