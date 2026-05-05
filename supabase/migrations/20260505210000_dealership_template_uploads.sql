-- =====================================================================
-- D-U6 Slice 6b — template intray.
--
-- Dealers upload their existing PDF/DOCX contracts into an intray. The
-- SaaS owner (Lorenzo + team, role `saas_admin`) downloads the file,
-- transcribes it into Tiptap on the dealership's behalf via
-- `/setari/documente/sablon/:type?dealership=:id` (act-as flow), and
-- marks the upload processed.
--
-- What this migration ships:
--   * `dealership_template_uploads` row per uploaded file, with status
--     workflow (pending → in_review → processed | rejected).
--   * Private storage bucket `template-uploads`, 20MB cap, PDF/DOCX/DOC
--     only.
--   * Storage RLS: dealership users may write/read inside their own
--     `<dealership_id>/...` prefix; saas_admin may read everything.
--   * Three SECURITY DEFINER RPCs for saas_admin status transitions.
--
-- Why a separate table from `dealership_document_templates`: the intray
-- lives in a different lifecycle (raw uploaded PDF, not a Tiptap doc)
-- and we want to retain the upload row even after the template is
-- published so dealers can see "Trimisă pe X, prelucrată pe Y".
-- =====================================================================

BEGIN;

-- 1. Table -----------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.dealership_template_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_review', 'processed', 'rejected')),
  notes TEXT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  resulting_template_id UUID REFERENCES public.dealership_document_templates(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dealership_template_uploads_dealership_idx
  ON public.dealership_template_uploads (dealership_id, uploaded_at DESC);

CREATE INDEX IF NOT EXISTS dealership_template_uploads_pending_idx
  ON public.dealership_template_uploads (status, uploaded_at DESC)
  WHERE status IN ('pending', 'in_review');

CREATE TRIGGER update_dealership_template_uploads_updated_at
  BEFORE UPDATE ON public.dealership_template_uploads
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. Table RLS -------------------------------------------------------------

ALTER TABLE public.dealership_template_uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dealership_template_uploads_select" ON public.dealership_template_uploads;
CREATE POLICY "dealership_template_uploads_select"
  ON public.dealership_template_uploads FOR SELECT
  TO authenticated
  USING (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

-- Dealership users can insert their own uploads at status='pending'.
DROP POLICY IF EXISTS "dealership_template_uploads_insert" ON public.dealership_template_uploads;
CREATE POLICY "dealership_template_uploads_insert"
  ON public.dealership_template_uploads FOR INSERT
  TO authenticated
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    AND uploaded_by = auth.uid()
    AND status = 'pending'
  );

-- Dealership users can DELETE their own uploads only while still pending
-- (no cancel-after-pickup). saas_admin can delete anything.
DROP POLICY IF EXISTS "dealership_template_uploads_delete" ON public.dealership_template_uploads;
CREATE POLICY "dealership_template_uploads_delete"
  ON public.dealership_template_uploads FOR DELETE
  TO authenticated
  USING (
    (
      dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
      AND status = 'pending'
    )
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

-- Updates are saas_admin-only — dealership users cannot mutate state.
-- All status transitions go through the SECURITY DEFINER RPCs below for
-- consistent audit metadata (processed_by, processed_at, etc.).
DROP POLICY IF EXISTS "dealership_template_uploads_update" ON public.dealership_template_uploads;
CREATE POLICY "dealership_template_uploads_update"
  ON public.dealership_template_uploads FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin'));

-- 3. Storage bucket --------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'template-uploads',
  'template-uploads',
  false,
  20971520, -- 20 MB
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword'
  ]
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS — folder structure: <dealership_id>/<upload_id>.<ext>
DROP POLICY IF EXISTS "template_uploads_storage_insert" ON storage.objects;
CREATE POLICY "template_uploads_storage_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'template-uploads'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "template_uploads_storage_select" ON storage.objects;
CREATE POLICY "template_uploads_storage_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'template-uploads'
    AND (
      (storage.foldername(name))[1] = (
        SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
      )
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
    )
  );

DROP POLICY IF EXISTS "template_uploads_storage_delete" ON storage.objects;
CREATE POLICY "template_uploads_storage_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'template-uploads'
    AND (
      (storage.foldername(name))[1] = (
        SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
      )
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
    )
  );

-- 4. saas_admin status transition RPCs -------------------------------------

-- Claim an upload (pending → in_review). Idempotent — re-claiming by the
-- same admin keeps the row in_review with refreshed processed_by metadata.
CREATE OR REPLACE FUNCTION public.claim_template_upload(p_id UUID)
RETURNS public.dealership_template_uploads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.dealership_template_uploads;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.dealership_template_uploads
  SET status = 'in_review',
      processed_by = (SELECT id FROM public.profiles WHERE id = auth.uid()),
      processed_at = NOW()
  WHERE id = p_id
    AND status IN ('pending', 'in_review')
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'upload not found or already processed' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_template_upload(UUID) FROM public;
GRANT EXECUTE ON FUNCTION public.claim_template_upload(UUID) TO authenticated;

-- Mark processed (in_review → processed), linking the resulting template.
CREATE OR REPLACE FUNCTION public.mark_template_upload_processed(
  p_id UUID,
  p_template_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.dealership_template_uploads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.dealership_template_uploads;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  UPDATE public.dealership_template_uploads
  SET status = 'processed',
      processed_by = (SELECT id FROM public.profiles WHERE id = auth.uid()),
      processed_at = NOW(),
      resulting_template_id = COALESCE(p_template_id, resulting_template_id),
      notes = COALESCE(p_notes, notes)
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'upload not found' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_template_upload_processed(UUID, UUID, TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.mark_template_upload_processed(UUID, UUID, TEXT) TO authenticated;

-- Reject (any → rejected) with a notes string surfaced to the dealer.
CREATE OR REPLACE FUNCTION public.reject_template_upload(
  p_id UUID,
  p_notes TEXT
)
RETURNS public.dealership_template_uploads
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.dealership_template_uploads;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_notes IS NULL OR length(trim(p_notes)) = 0 THEN
    RAISE EXCEPTION 'notes required for rejection' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.dealership_template_uploads
  SET status = 'rejected',
      processed_by = (SELECT id FROM public.profiles WHERE id = auth.uid()),
      processed_at = NOW(),
      notes = p_notes
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'upload not found' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_template_upload(UUID, TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.reject_template_upload(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
