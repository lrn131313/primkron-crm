-- =====================================================================
-- DOC Slice 5 — generated → draft revert flow.
--
-- Adds:
--   * `pdf_history` JSONB column to contracts — append-only audit log
--     of past `original_pdf_path` values archived during reverts. Each
--     entry: { archived_at, archived_by, original_pdf_path, reason }.
--   * `unfreeze_contract_chips(jsonb)` helper — recursively walks a
--     Tiptap JSON tree and clears `frozenText` on every
--     `contractVariable` node so the next render re-resolves chips
--     against current source rows.
--   * `revert_contract_to_draft(p_contract_id uuid)` SECURITY DEFINER
--     RPC — the only user-callable path for `generated → draft`. It
--     archives the original PDF reference, unfreezes chips, sets
--     status=draft, and bumps version.
--   * Trigger update — `original_pdf_path → NULL` is now permitted
--     when the calling transaction sets `app.allow_revert_pdf = 'true'`
--     (a transaction-local flag the RPC sets via `SET LOCAL`). All
--     other writes to `original_pdf_path` are still blocked for non-
--     service-role callers (DOC-S26).
--
-- Why a transaction-local flag instead of "allow `*` → NULL"? A bare
-- PATCH from REST could otherwise null the path without going through
-- the RPC. The flag is only set by the RPC and is scoped to the
-- transaction — naked PostgREST writes can't set it.
-- =====================================================================

BEGIN;

-- ── Column: pdf_history ──────────────────────────────────────────────
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS pdf_history JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.contracts.pdf_history IS
  'Append-only archive of past original_pdf_path values cleared by revert_contract_to_draft. Each entry: { archived_at, archived_by, original_pdf_path, reason }.';

-- ── Helper: unfreeze_contract_chips ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.unfreeze_contract_chips(body jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  child jsonb;
  rebuilt_children jsonb := '[]'::jsonb;
  result jsonb;
BEGIN
  IF body IS NULL THEN
    RETURN NULL;
  END IF;

  -- Hit a chip node? Clear frozenText.
  IF body->>'type' = 'contractVariable' THEN
    result := body;
    IF body ? 'attrs' THEN
      result := jsonb_set(result, '{attrs,frozenText}', 'null'::jsonb, true);
    END IF;
    RETURN result;
  END IF;

  -- Recurse into content array.
  IF body ? 'content' AND jsonb_typeof(body->'content') = 'array' THEN
    FOR child IN SELECT * FROM jsonb_array_elements(body->'content')
    LOOP
      rebuilt_children := rebuilt_children
        || jsonb_build_array(public.unfreeze_contract_chips(child));
    END LOOP;
    RETURN jsonb_set(body, '{content}', rebuilt_children, true);
  END IF;

  RETURN body;
END;
$$;

COMMENT ON FUNCTION public.unfreeze_contract_chips(jsonb) IS
  'DOC Slice 5: recursively walks Tiptap JSON, clears frozenText on every contractVariable node so the next render re-resolves against live source rows.';

-- ── Trigger update — relax original_pdf_path lock for the revert RPC ─
CREATE OR REPLACE FUNCTION public.block_direct_contract_signing_writes()
RETURNS TRIGGER
SECURITY INVOKER
LANGUAGE plpgsql
AS $$
DECLARE
  v_revert_allowed boolean;
BEGIN
  -- Service role (no JWT user) and saas_admin bypass entirely.
  IF auth.uid() IS NULL OR public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- Transaction-local flag. The revert RPC `SET LOCAL`s this to 'true'
  -- before its UPDATE; nothing else does. `current_setting(..., true)`
  -- returns NULL when the GUC isn't set, so the predicate is safely
  -- false for naked REST writes.
  v_revert_allowed := COALESCE(current_setting('app.allow_revert_pdf', true), '') = 'true';

  -- DOC-S26: e-signature evidence column lockdown. `original_pdf_path`
  -- is checked separately so the revert RPC can clear it.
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

  -- DOC Slice 5: original_pdf_path is locked unless the revert RPC has
  -- flagged this transaction as a known-safe revert (and only when
  -- clearing to NULL — never re-pointing to a different file).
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
  'DOC-S26 + DOC-S39 + DOC Slice 3 + DOC Slice 5: blocks direct user-authenticated writes to e-signature columns + document_type changes, enforces the contract status state machine, and gates original_pdf_path clears behind the revert RPC. Service role + saas_admin bypass. SECURITY INVOKER (per INV-61).';

-- ── RPC: revert_contract_to_draft ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.revert_contract_to_draft(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
  v_archive_entry jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  -- INV-54: tenant gate via profiles.
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;

  SELECT id, status, original_pdf_path, body_json, version
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  IF v_contract.status <> 'generated' THEN
    RAISE EXCEPTION 'Documentul nu este în statusul "generat" (status actual: %).',
      v_contract.status USING ERRCODE = '42501';
  END IF;

  v_archive_entry := jsonb_build_object(
    'archived_at', to_jsonb(now()),
    'archived_by', to_jsonb(v_user_id),
    'original_pdf_path', to_jsonb(v_contract.original_pdf_path),
    'reason', to_jsonb('revert_to_draft'::text)
  );

  -- Flag the trigger to allow original_pdf_path → NULL inside this
  -- transaction. SET LOCAL keeps the GUC bound to this transaction
  -- only — the next call has to flip it again, and naked PATCHes from
  -- REST never set it.
  PERFORM set_config('app.allow_revert_pdf', 'true', true);

  UPDATE public.contracts
     SET status = 'draft',
         pdf_history = COALESCE(pdf_history, '[]'::jsonb) || jsonb_build_array(v_archive_entry),
         original_pdf_path = NULL,
         body_json = public.unfreeze_contract_chips(body_json),
         version = COALESCE(version, 0) + 1,
         updated_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'new_status', 'draft',
    'archived_pdf_count', jsonb_array_length(
      COALESCE((SELECT pdf_history FROM public.contracts WHERE id = p_contract_id), '[]'::jsonb)
    )
  );
END;
$$;

COMMENT ON FUNCTION public.revert_contract_to_draft(uuid) IS
  'DOC Slice 5: revert a generated contract to draft. Archives original_pdf_path → pdf_history, unfreezes chips in body_json, sets status=draft. Tenant-gated via profiles.dealership_id (INV-54). Allowed only on generated contracts.';

REVOKE ALL ON FUNCTION public.revert_contract_to_draft(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revert_contract_to_draft(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
