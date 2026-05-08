-- =====================================================================
-- DOC Slice 3 — `document_type` is immutable on edit.
--
-- The Edit form already hides the document-type selector when editing
-- and the mutation strips `document_type` from the update payload, but
-- a user could still PATCH `/rest/v1/contracts {document_type:'oferta'}`
-- via PostgREST and reclassify a generated contract — confusing the
-- per-type render pipeline (template selection, signed-PDF mirror,
-- cascade behaviour) and breaking the audit trail.
--
-- Defense-in-depth: extend block_direct_contract_signing_writes with a
-- guard that raises 42501 on any user-side change of document_type.
-- Service role + saas_admin still bypass (top of function), so seed
-- migrations and admin tooling keep working.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.block_direct_contract_signing_writes()
RETURNS TRIGGER
SECURITY INVOKER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Service role (no JWT user) and saas_admin bypass entirely.
  IF auth.uid() IS NULL OR public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- DOC-S26: block edits to e-signature evidence columns.
  IF NEW.docuseal_template_id IS DISTINCT FROM OLD.docuseal_template_id
     OR NEW.docuseal_submission_id IS DISTINCT FROM OLD.docuseal_submission_id
     OR NEW.docuseal_status IS DISTINCT FROM OLD.docuseal_status
     OR NEW.docuseal_sent_at IS DISTINCT FROM OLD.docuseal_sent_at
     OR NEW.docuseal_completed_at IS DISTINCT FROM OLD.docuseal_completed_at
     OR NEW.signed_pdf_path IS DISTINCT FROM OLD.signed_pdf_path
     OR NEW.original_pdf_path IS DISTINCT FROM OLD.original_pdf_path
  THEN
    RAISE EXCEPTION 'Coloanele e-signature (docuseal_*, signed_pdf_path, original_pdf_path) nu pot fi modificate direct. Folosește /api/submit-to-docuseal sau webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC Slice 3: document_type is set at creation only. Reclassifying
  -- a generated contract would invalidate the per-type render pipeline
  -- (template, signed-PDF mirror, sales cascade) and break the audit
  -- trail. Anulare + recreare is the supported path.
  IF NEW.document_type IS DISTINCT FROM OLD.document_type THEN
    RAISE EXCEPTION 'Tipul documentului nu poate fi modificat după creare. Anulează documentul și creează unul nou cu tipul corect.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S26: block status='signed' flips for contracts that ARE in the
  -- e-signature flow. Paper contracts (submission_id IS NULL) keep the
  -- ability to be marked signed manually.
  IF NEW.status = 'signed'
     AND (OLD.status IS NULL OR OLD.status <> 'signed')
     AND OLD.docuseal_submission_id IS NOT NULL
  THEN
    RAISE EXCEPTION 'Contractul a fost trimis la semnare electronică — statusul "signed" se setează doar prin webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S39: same-status no-op short-circuit. Autosave (body_json /
  -- body_html updates) doesn't change status; without this the
  -- allowlist below would reject every (X, X) pair as "not allowed".
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- DOC-S39: allow paper contract signings to reach here. The e-sig
  -- block above already filtered out submission_id-bearing contracts;
  -- what remains is the manual paper-signing path.
  IF NEW.status = 'signed' THEN
    RETURN NEW;
  END IF;

  -- DOC-S39: signed contracts cannot be reactivated. The user-facing
  -- cancel_signed_contract RPC offers `cancelled` and `reziliat` as
  -- exit choices; everything else is forbidden.
  IF OLD.status = 'signed' THEN
    IF NEW.status NOT IN ('cancelled', 'reziliat') THEN
      RAISE EXCEPTION 'Contractul semnat nu poate fi reactivat. Folosește anularea sau rezilierea.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39: non-signed → non-signed allowlist.
  IF NOT (
    (OLD.status = 'draft'     AND NEW.status IN ('generated', 'cancelled'))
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

COMMENT ON FUNCTION public.block_direct_contract_signing_writes() IS
  'DOC-S26 + DOC-S39 + DOC Slice 3: blocks direct user-authenticated writes to e-signature columns, blocks document_type changes, and enforces the contract status state machine. Service role + saas_admin bypass. SECURITY INVOKER (per INV-61).';

NOTIFY pgrst, 'reload schema';

COMMIT;
