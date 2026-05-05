-- =====================================================================
-- D-U6 Slice 8b — DocuSeal e-signature integration on `contracts`.
--
-- Additive only: every column nullable, defaults safe. Running this
-- against prod cannot break any existing query (no DROP, no NOT NULL).
--
-- Lifecycle on the row, driven by DocuSeal's webhook events:
--   * `created`    — submission opened in DocuSeal, email queued
--   * `sent`       — email delivered to signer
--   * `opened`     — signer opened the link
--   * `completed`  — signed; `signed_pdf_path` is mirrored back into
--                    Supabase Storage so we never depend on DocuSeal
--                    being online to retrieve the final PDF
--   * `expired` / `declined` — terminal failure states
--
-- We keep `docuseal_template_id` so re-signing can reuse the same
-- DocuSeal template instead of re-uploading the PDF.
-- =====================================================================

BEGIN;

ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS docuseal_template_id   TEXT,
  ADD COLUMN IF NOT EXISTS docuseal_submission_id TEXT,
  ADD COLUMN IF NOT EXISTS docuseal_status        TEXT,
  ADD COLUMN IF NOT EXISTS docuseal_sent_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS docuseal_completed_at  TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS signed_pdf_path        TEXT;

-- Webhook lookup is by submission_id; partial index keeps it tiny.
CREATE INDEX IF NOT EXISTS idx_contracts_docuseal_submission_id
  ON public.contracts (docuseal_submission_id)
  WHERE docuseal_submission_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';

COMMIT;
