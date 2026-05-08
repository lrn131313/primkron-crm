-- =====================================================================
-- DOC-S39 follow-up — allow `draft → trimis` direct transition.
--
-- The original allowlist forced `draft → generated → trimis`, but the
-- header status dropdown lets the dealer pick `trimis` directly when
-- they've already sent the document out-of-band (or want to skip the
-- explicit "Marchează generat" step). Blocking it produced a confusing
-- raw 42501 toast: "Tranziție status invalidă: draft → trimis."
--
-- The chip-freeze that runs on draft→generated is a UX ergonomic, not
-- a strict invariant — skipping it is the dealer's choice when they
-- bypass the canonical flow.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.block_direct_contract_signing_writes()
RETURNS TRIGGER
SECURITY INVOKER
LANGUAGE plpgsql
AS $$
DECLARE
  v_revert_allowed boolean;
BEGIN
  IF auth.uid() IS NULL OR public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  v_revert_allowed := COALESCE(current_setting('app.allow_revert_pdf', true), '') = 'true';

  -- DOC-S26: e-signature evidence column lockdown.
  IF NEW.docuseal_template_id IS DISTINCT FROM OLD.docuseal_template_id
     OR NEW.docuseal_submission_id IS DISTINCT FROM OLD.docuseal_submission_id
     OR NEW.docuseal_status IS DISTINCT FROM OLD.docuseal_status
     OR NEW.docuseal_sent_at IS DISTINCT FROM OLD.docuseal_sent_at
     OR NEW.docuseal_completed_at IS DISTINCT FROM OLD.docuseal_completed_at
     OR NEW.signed_pdf_path IS DISTINCT FROM OLD.signed_pdf_path
  THEN
    RAISE EXCEPTION 'Coloanele e-signature (docuseal_*, signed_pdf_path) nu pot fi modificate direct. Folosește /api/submit-to-docuseal sau webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC Slice 5: original_pdf_path locked unless the revert RPC opts in.
  IF NEW.original_pdf_path IS DISTINCT FROM OLD.original_pdf_path THEN
    IF NOT (v_revert_allowed AND NEW.original_pdf_path IS NULL) THEN
      RAISE EXCEPTION 'Coloana original_pdf_path nu poate fi modificată direct. Folosește /api/submit-to-docuseal sau RPC revert_contract_to_draft.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- DOC Slice 3: document_type immutable on edit.
  IF NEW.document_type IS DISTINCT FROM OLD.document_type THEN
    RAISE EXCEPTION 'Tipul documentului nu poate fi modificat după creare. Anulează documentul și creează unul nou cu tipul corect.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S26: block status='signed' flips for e-sig contracts.
  IF NEW.status = 'signed'
     AND (OLD.status IS NULL OR OLD.status <> 'signed')
     AND OLD.docuseal_submission_id IS NOT NULL
  THEN
    RAISE EXCEPTION 'Contractul a fost trimis la semnare electronică — statusul "signed" se setează doar prin webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S39: same-status no-op short-circuit (autosave path).
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- DOC-S39: paper-contract signing path reaches here.
  IF NEW.status = 'signed' THEN
    RETURN NEW;
  END IF;

  -- DOC-S39: signed contracts cannot be reactivated.
  IF OLD.status = 'signed' THEN
    IF NEW.status NOT IN ('cancelled', 'reziliat') THEN
      RAISE EXCEPTION 'Contractul semnat nu poate fi reactivat. Folosește anularea sau rezilierea.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39 (revised 2026-05-09): non-signed → non-signed allowlist.
  -- `draft → trimis` is now permitted as a shortcut path (skip the
  -- explicit "Marchează generat" step when the dealer has sent the
  -- document out-of-band).
  IF NOT (
    (OLD.status = 'draft'     AND NEW.status IN ('generated', 'trimis', 'cancelled'))
    OR (OLD.status = 'generated' AND NEW.status IN ('draft', 'trimis', 'cancelled'))
    OR (OLD.status = 'trimis'    AND NEW.status IN ('cancelled', 'reziliat'))
    OR OLD.status IS NULL
  ) THEN
    RAISE EXCEPTION 'Tranziție status invalidă: % → %.', OLD.status, NEW.status
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
