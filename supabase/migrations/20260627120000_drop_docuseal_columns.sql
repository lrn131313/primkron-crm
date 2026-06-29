-- Documenso teardown (2026-06-27): drop the now-dead docuseal_* evidence
-- columns on contracts and unwire the signing-guard trigger from them.
--
-- Context: Documenso is dropped (droplet decommissioned; 0 contracts ever used
-- e-sign — all 5 docuseal_* columns are NULL across every row, so this is a
-- zero-data-loss drop). The send/receive code (submit-to-docuseal, webhook) is
-- already removed.
--
-- The trigger block_direct_contract_signing_writes() is the FULL contract
-- state-machine + integrity guard, NOT docuseal-specific. We rewrite it to
-- remove ONLY the two clauses that reference docuseal_* columns, preserving
-- every other guard verbatim:
--   * signed_pdf_path stays locked (its own clause now);
--   * original_pdf_path revert-RPC lock — unchanged;
--   * document_type immutability — unchanged;
--   * terminal-status closure (cancelled/reziliat) — unchanged;
--   * the trimis→signed paper path + signed→cancel/reziliat + the non-signed
--     status allowlist — unchanged.
-- Removed: the docuseal_* column-lockdown checks (columns are gone) and the
-- "e-sig contracts reach signed only via webhook" rule (Documenso is gone; the
-- paper path is now the only route to signed — correct for 0 e-sign contracts).

CREATE OR REPLACE FUNCTION public.block_direct_contract_signing_writes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_revert_allowed boolean;
BEGIN
  -- Admin-role allowlist bypass.
  IF current_user IN ('service_role', 'postgres', 'supabase_admin')
     OR public.is_saas_admin(auth.uid())
  THEN
    RETURN NEW;
  END IF;

  v_revert_allowed := COALESCE(current_setting('app.allow_revert_pdf', true), '') = 'true';

  -- Signed-artifact pointer lockdown. signed_pdf_path is set only by
  -- server-side flows; clients can never write it directly. (The docuseal_*
  -- evidence columns that used to be locked here were dropped with Documenso.)
  IF NEW.signed_pdf_path IS DISTINCT FROM OLD.signed_pdf_path THEN
    RAISE EXCEPTION 'Coloana signed_pdf_path nu poate fi modificată direct.'
      USING ERRCODE = '42501';
  END IF;

  -- original_pdf_path locked unless the revert RPC opts in.
  IF NEW.original_pdf_path IS DISTINCT FROM OLD.original_pdf_path THEN
    IF NOT (v_revert_allowed AND NEW.original_pdf_path IS NULL) THEN
      RAISE EXCEPTION 'Coloana original_pdf_path nu poate fi modificată direct. Folosește RPC revert_contract_to_draft.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- document_type immutable on edit.
  IF NEW.document_type IS DISTINCT FROM OLD.document_type THEN
    RAISE EXCEPTION 'Tipul documentului nu poate fi modificat după creare. Anulează documentul și creează unul nou cu tipul corect.'
      USING ERRCODE = '42501';
  END IF;

  -- Same-status no-op short-circuit.
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  -- Terminal statuses are explicitly closed — no outbound transitions.
  IF OLD.status IN ('cancelled', 'reziliat') THEN
    RAISE EXCEPTION 'Documentele anulate sau reziliate sunt finalizate și nu mai pot fi reactivate.'
      USING ERRCODE = '42501';
  END IF;

  -- Paper-contract path: only trimis → signed.
  IF NEW.status = 'signed' THEN
    IF OLD.status <> 'trimis' THEN
      RAISE EXCEPTION 'Contractul trebuie să treacă prin statusul "trimis" înainte de a fi marcat ca semnat.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- signed → cancelled / reziliat allowed only.
  IF OLD.status = 'signed' THEN
    IF NEW.status NOT IN ('cancelled', 'reziliat') THEN
      RAISE EXCEPTION 'Contractul semnat nu poate fi reactivat. Folosește anularea sau rezilierea.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Non-signed → non-signed allowlist (state machine).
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
$function$;

-- Drop the docuseal-only index + CHECK constraint, then the columns.
DROP INDEX IF EXISTS public.idx_contracts_docuseal_submission_id_uniq;
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_docuseal_status_chk;

ALTER TABLE public.contracts
  DROP COLUMN IF EXISTS docuseal_template_id,
  DROP COLUMN IF EXISTS docuseal_submission_id,
  DROP COLUMN IF EXISTS docuseal_status,
  DROP COLUMN IF EXISTS docuseal_sent_at,
  DROP COLUMN IF EXISTS docuseal_completed_at;
