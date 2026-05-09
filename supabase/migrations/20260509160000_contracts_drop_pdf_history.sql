-- =====================================================================
-- DOC Slice 5 follow-up — drop pdf_history audit log.
--
-- The original DOC Slice 5 design archived old `original_pdf_path`
-- values into a `pdf_history` JSONB column on revert. In practice:
--   * No UI ever consumed it (verified via grep — only the RPC + the
--     auto-generated Supabase types referenced the column).
--   * Storage orphan PDFs accumulated forever — the path was archived
--     in DB but the file in `contract-files` was never deleted.
--   * The column itself was unprotected: any authenticated PATCH could
--     wipe the "audit" log (review-all 2026-05-09, finding F1).
--
-- New design: hard-delete the previous PDF from Storage on revert.
-- Generated PDFs that were reverted to draft never reached the customer
-- (still internal until "trimis"), so there is no retention obligation.
-- =====================================================================

BEGIN;

-- ── Drop the audit-log column ────────────────────────────────────────
ALTER TABLE public.contracts
  DROP COLUMN IF EXISTS pdf_history;

-- ── Rewrite revert_contract_to_draft — no archive, return path ───────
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

  SELECT id, status, original_pdf_path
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

  -- Flag the trigger to allow original_pdf_path → NULL inside this
  -- transaction. SET LOCAL keeps the GUC bound to this transaction
  -- only — the next call has to flip it again, and naked PATCHes from
  -- REST never set it.
  PERFORM set_config('app.allow_revert_pdf', 'true', true);

  UPDATE public.contracts
     SET status = 'draft',
         original_pdf_path = NULL,
         body_json = public.unfreeze_contract_chips(body_json),
         version = COALESCE(version, 0) + 1,
         updated_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
     AND status = 'generated';

  -- Return the previous path so the caller can hard-delete it from
  -- Storage. NULL is acceptable — caller no-ops the delete.
  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'new_status', 'draft',
    'archived_pdf_path', v_contract.original_pdf_path
  );
END;
$$;

COMMENT ON FUNCTION public.revert_contract_to_draft(uuid) IS
  'DOC Slice 5 (revised 2026-05-09): revert a generated contract to draft. Clears original_pdf_path, unfreezes chips, sets status=draft. Returns the previous path so the caller can hard-delete the orphan PDF from Storage. Tenant-gated via profiles.dealership_id (INV-54).';

REVOKE ALL ON FUNCTION public.revert_contract_to_draft(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revert_contract_to_draft(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
