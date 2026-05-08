-- =====================================================================
-- DOC-S39 — extend block_direct_contract_signing_writes with a
-- state-machine allowlist for user-side status transitions.
--
-- Audit catch (post-DOC-S audit): the trigger from migration
-- 20260508120000 only blocks direct writes to docuseal_* columns and
-- the *→signed flip on e-sig contracts. It does NOT block other
-- forbidden transitions a user could PATCH directly via PostgREST:
--
--   * trimis → draft     (un-send a sent contract)
--   * trimis → generated (rewind to before-send)
--   * cancelled → *      (resurrect a cancelled contract)
--   * reziliat → *       (resurrect a rescinded contract)
--   * signed → trimis / generated / draft (reactivate signed contract)
--
-- The new "Editează" button (Slice 4) disables itself on these
-- statuses, but UI-only enforcement is bypassable. This migration
-- enforces the same matrix at the DB level.
--
-- Allowlist (caller is non-service-role, non-saas_admin, status
-- changed):
--
--   draft       → generated, cancelled
--   generated   → draft, trimis, cancelled
--   trimis      → cancelled, reziliat
--   signed      → cancelled, reziliat   (cancel_signed_contract RPC)
--   cancelled   → ∅                      (terminal)
--   reziliat    → ∅                      (terminal)
--   * → signed  → reaches this block only for paper contracts
--                  (submission_id IS NULL); the existing block above
--                  rejects e-sig contracts. Allowed here.
--   same       → no-op short-circuit (autosave path; body_json /
--                 body_html updates don't change status).
--
-- Service role + saas_admin still bypass entirely (top of function).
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
  'DOC-S26 + DOC-S39: blocks direct user-authenticated writes to e-signature columns AND enforces the contract status state machine. Service role + saas_admin bypass. SECURITY INVOKER (per INV-61).';

NOTIFY pgrst, 'reload schema';

COMMIT;
