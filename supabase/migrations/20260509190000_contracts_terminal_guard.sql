-- =====================================================================
-- review-all 2026-05-09 finding F9 — explicit terminal-status rejection.
--
-- Today the trigger blocks transitions OUT of `cancelled` and `reziliat`
-- only by *implicit* fall-through to the generic allowlist `RAISE`.
-- That works (those statuses don't appear in the allowlist for OLD), but
-- the rule is brittle: a future maintainer extending the allowlist could
-- accidentally re-enable transitions out of a terminal state without
-- realising it.
--
-- Make the rule explicit at the top of the transition logic, with its
-- own dedicated error message.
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
  -- F5 (2026-05-09): explicit admin-role allowlist instead of
  -- `auth.uid() IS NULL`.
  IF current_user IN ('service_role', 'postgres', 'supabase_admin')
     OR public.is_saas_admin(auth.uid())
  THEN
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

  -- DOC-S39 (strict): same-status no-op short-circuit.
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- F9 (2026-05-09): terminal statuses are explicitly closed. cancelled
  -- and reziliat have no valid outbound transitions — they're the
  -- end of the graph. Previously this was enforced implicitly by the
  -- generic allowlist's fall-through; now it's a dedicated branch with
  -- its own error message so future maintainers can't break the rule by
  -- adding a new entry to the OLD-status allowlist below.
  IF OLD.status IN ('cancelled', 'reziliat') THEN
    RAISE EXCEPTION 'Documentele anulate sau reziliate sunt finalizate și nu mai pot fi reactivate.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S39 (strict): e-sig contracts get `signed` ONLY via webhook.
  IF NEW.status = 'signed' AND OLD.docuseal_submission_id IS NOT NULL THEN
    RAISE EXCEPTION 'Contractul a fost trimis la semnare electronică — statusul "signed" se setează doar prin webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  -- DOC-S39 (strict): paper-contract path. Only trimis → signed.
  IF NEW.status = 'signed' THEN
    IF OLD.status <> 'trimis' THEN
      RAISE EXCEPTION 'Contractul trebuie să treacă prin statusul "trimis" înainte de a fi marcat ca semnat.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39 (strict): signed → cancelled / reziliat allowed only.
  IF OLD.status = 'signed' THEN
    IF NEW.status NOT IN ('cancelled', 'reziliat') THEN
      RAISE EXCEPTION 'Contractul semnat nu poate fi reactivat. Folosește anularea sau rezilierea.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- DOC-S39 (strict): non-signed → non-signed allowlist.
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
  'DOC-S26 + DOC-S39 (strict) + DOC Slice 3 + DOC Slice 5 + F5 + F9 (2026-05-09): explicit role allowlist + explicit terminal-status guard for cancelled/reziliat. Enforces canonical contract status path draft → generated → trimis → signed (with cancelled/reziliat as terminals). SECURITY INVOKER (per INV-61).';

NOTIFY pgrst, 'reload schema';

COMMIT;
