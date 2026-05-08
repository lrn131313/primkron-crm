-- =====================================================================
-- DOC-S39 follow-up — STRICT canonical path enforcement.
--
-- Per product decision (2026-05-09): a contract MUST flow through every
-- stage in order. No shortcuts:
--
--     draft → generated → trimis → signed
--                        ↘ cancelled / reziliat (any non-terminal)
--
-- This migration:
--   * Reverts the `draft → trimis` shortcut added in 20260509140000.
--   * Removes the paper-contract `* → signed` bypass — paper signings
--     must also pass through `trimis`. The only `→ signed` transition
--     allowed user-side is `trimis → signed`. E-sig still goes via
--     the webhook (auth.uid() IS NULL bypass at top of trigger).
--
-- Allowed user-side transitions:
--   draft       → generated, cancelled
--   generated   → draft, trimis, cancelled
--   trimis      → signed, cancelled, reziliat
--   signed      → cancelled, reziliat
--   cancelled   → ∅ (terminal)
--   reziliat    → ∅ (terminal)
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

  -- DOC-S39 (strict 2026-05-09): same-status no-op short-circuit.
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- DOC-S39 (strict): e-sig contracts get `signed` ONLY via webhook.
  -- The webhook runs as service role (auth.uid() IS NULL) and bypasses
  -- this whole function at the top. If we reach here with submission_id
  -- set AND target=signed, this is a forged user-side flip — block.
  IF NEW.status = 'signed' AND OLD.docuseal_submission_id IS NOT NULL THEN
    RAISE EXCEPTION 'Contractul a fost trimis la semnare electronică — statusul "signed" se setează doar prin webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S39 (strict): paper-contract path. The only user-side route to
  -- `signed` is `trimis → signed`. Even paper contracts must pass
  -- through `generated` and `trimis` first — no shortcut from draft or
  -- generated to signed. Same applies if OLD.status is signed/cancelled/
  -- reziliat (terminals — see below).
  IF NEW.status = 'signed' THEN
    IF OLD.status <> 'trimis' THEN
      RAISE EXCEPTION 'Contractul trebuie să treacă prin statusul "trimis" înainte de a fi marcat ca semnat.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39 (strict): signed → cancelled / reziliat allowed (and only
  -- those). Any other transition out of signed is forbidden.
  IF OLD.status = 'signed' THEN
    IF NEW.status NOT IN ('cancelled', 'reziliat') THEN
      RAISE EXCEPTION 'Contractul semnat nu poate fi reactivat. Folosește anularea sau rezilierea.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39 (strict): non-signed → non-signed allowlist. NO shortcuts.
  -- draft → trimis is REMOVED; the dealer must mark generated first.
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
  'DOC-S26 + DOC-S39 (strict) + DOC Slice 3 + DOC Slice 5: enforces the canonical contract status path draft → generated → trimis → signed (with cancelled/reziliat as terminals). Service role + saas_admin bypass. SECURITY INVOKER (per INV-61).';

NOTIFY pgrst, 'reload schema';

COMMIT;
