-- =====================================================================
-- DOC-S audit Slice 3 — lock down direct writes to e-signature columns.
--
-- Audit finding DOC-S26 [HIGH]: a dealer-authenticated user can PATCH
-- their own contract via PostgREST and set `docuseal_status='completed'`
-- + `signed_pdf_path='fake.pdf'` directly, falsifying the e-signature
-- audit trail. This is NOT cross-tenant (RLS still gates dealership),
-- but it breaks compliance with Romanian e-signature law.
--
-- Fix is scoped specifically to e-signature evidence — `status='signed'`
-- and `signed_date` remain user-writable to support paper contracts
-- (signed in person, not through Documenso). The dealer can still mark
-- a paper contract as signed; what they CANNOT do is forge electronic
-- signing evidence (Documenso lifecycle columns + signed_pdf_path).
--
-- Mirrors INV-55 (Pipeline state machine) + INV-61 (profiles
-- dealership_id immutable):
--   * BEFORE UPDATE trigger blocks edits to docuseal_*, signed_pdf_path,
--     original_pdf_path AND blocks `status='signed'` flips for contracts
--     that ARE in the e-signature flow (docuseal_submission_id NOT NULL)
--     — those must come via webhook.
--   * Trigger uses SECURITY INVOKER so auth.uid() reflects the caller.
--     Service role (auth.uid() IS NULL) and saas_admin bypass — that's
--     how /api/submit-to-docuseal and the Documenso webhook keep working.
--   * Additive constraints from DOC-S29 + DOC-S30: partial UNIQUE on
--     docuseal_submission_id (a Documenso id can never bind two
--     contracts even on a TOCTOU race), CHECK enum on docuseal_status.
-- =====================================================================

BEGIN;

-- ── DOC-S26: signing-state immutability trigger ──────────────────────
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

  -- Block edits to any e-signature evidence column. These columns
  -- represent Documenso's lifecycle output and must only ever be written
  -- by /api/submit-to-docuseal or the Documenso webhook (both run under
  -- service role).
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

  -- Block status='signed' flips for contracts that ARE in the
  -- e-signature flow (docuseal_submission_id was set by the submit
  -- handler). Those must come via webhook. Contracts that NEVER entered
  -- the e-signature flow (paper contracts) can still be marked signed
  -- manually — useContractMutations needs that for in-person signings.
  IF NEW.status = 'signed'
     AND (OLD.status IS NULL OR OLD.status <> 'signed')
     AND OLD.docuseal_submission_id IS NOT NULL
  THEN
    RAISE EXCEPTION 'Contractul a fost trimis la semnare electronică — statusul "signed" se setează doar prin webhook-ul Documenso.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_block_direct_contract_signing_writes ON public.contracts;
CREATE TRIGGER trg_block_direct_contract_signing_writes
  BEFORE UPDATE ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.block_direct_contract_signing_writes();

COMMENT ON FUNCTION public.block_direct_contract_signing_writes() IS
  'DOC-S26: blocks direct user-authenticated writes to e-signature columns and forbidden status transitions. Service role + saas_admin bypass. SECURITY INVOKER (per INV-61) so auth.uid() reflects the caller.';

-- ── DOC-S29: partial UNIQUE on docuseal_submission_id ────────────────
-- A Documenso document id must never bind to two CRM contracts. The
-- existing index `idx_contracts_docuseal_submission_id` is non-unique —
-- replace it with a partial unique index keyed on the same predicate.
DROP INDEX IF EXISTS public.idx_contracts_docuseal_submission_id;
CREATE UNIQUE INDEX idx_contracts_docuseal_submission_id_uniq
  ON public.contracts (docuseal_submission_id)
  WHERE docuseal_submission_id IS NOT NULL;

-- ── DOC-S30: CHECK enum on docuseal_status ───────────────────────────
-- Lifecycle values written by the codebase. NULL allowed (initial state
-- before submission). 'submitting' reserved for the TOCTOU atomic-claim
-- pattern (Slice 6).
ALTER TABLE public.contracts
  ADD CONSTRAINT contracts_docuseal_status_chk
  CHECK (
    docuseal_status IS NULL
    OR docuseal_status IN (
      'submitting',
      'sent',
      'opened',
      'in_progress',
      'completed',
      'declined',
      'cancelled'
    )
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
