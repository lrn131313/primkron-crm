-- =====================================================================
-- T1.1 — Modification request flow on dealership_template_uploads.
--
-- Context: dealers see their templates as read-only (no Personalizează).
-- They can either upload a brand-new template (existing flow,
-- is_modification_request=false) or request a tweak to an existing
-- template (new flow, is_modification_request=true). For modification
-- requests the file is optional — dealer may attach an annotated PDF
-- but is more likely to just describe the change in modification_notes.
--
-- Schema changes:
--   * Add is_modification_request, target_template_id, modification_notes.
--   * Loosen NOT NULL on file fields (storage_path, mime_type, file_size,
--     original_filename) — modification requests can be notes-only.
--   * Add CHECK ensuring either a complete file OR a modification request
--     with non-empty notes (no half-uploads).
-- =====================================================================

BEGIN;

-- 1. New columns ---------------------------------------------------------
ALTER TABLE public.dealership_template_uploads
  ADD COLUMN is_modification_request boolean NOT NULL DEFAULT false,
  ADD COLUMN target_template_id uuid REFERENCES public.dealership_document_templates(id) ON DELETE SET NULL,
  ADD COLUMN modification_notes text;

-- 2. Loosen file-field NOT NULLs ----------------------------------------
ALTER TABLE public.dealership_template_uploads
  ALTER COLUMN storage_path DROP NOT NULL,
  ALTER COLUMN mime_type DROP NOT NULL,
  ALTER COLUMN file_size DROP NOT NULL,
  ALTER COLUMN original_filename DROP NOT NULL;

-- 3. CHECK constraint — payload must be coherent ------------------------
-- New uploads (is_modification_request=false): require a complete file.
-- Modification requests (is_modification_request=true): require non-empty
--   notes; file fields optional.
ALTER TABLE public.dealership_template_uploads
  ADD CONSTRAINT dealership_template_uploads_payload_chk CHECK (
    (
      is_modification_request = false
      AND storage_path IS NOT NULL
      AND mime_type IS NOT NULL
      AND file_size IS NOT NULL
      AND original_filename IS NOT NULL
    )
    OR
    (
      is_modification_request = true
      AND modification_notes IS NOT NULL
      AND length(trim(modification_notes)) > 0
    )
  );

-- 4. Index on target_template_id for admin "modifications for X" queries.
CREATE INDEX IF NOT EXISTS dealership_template_uploads_target_template_idx
  ON public.dealership_template_uploads (target_template_id)
  WHERE target_template_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';

COMMIT;
