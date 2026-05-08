-- =====================================================================
-- DOC Slice 6 — clone_contract_to_draft RPC.
--
-- Use case: a contract reached a terminal state (`cancelled`,
-- `reziliat`) and the dealer needs to start over with a fresh draft
-- that retains the typed body, contract_data blob, customer/car/sale
-- references — basically everything except the immutable identifiers.
--
-- The existing top-level "Duplică" navigate-to-new-form path is lossy
-- (skips body_json + contract_data), so this RPC is the
-- "preserve-everything" alternative wired from `<DocumentActions>` on
-- terminal statuses.
--
-- Tenant-gated via profiles.dealership_id (INV-54). Returns the new
-- contract id so the UI can navigate to it.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.clone_contract_to_draft(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_source record;
  v_new_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești autentificat' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
   WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Nu ești asociat unui dealership' USING ERRCODE = '42501';
  END IF;

  SELECT *
    INTO v_source
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul sursă nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  -- contract_number is filled atomically by the
  -- generate_contract_number BEFORE INSERT trigger; we pass an empty
  -- placeholder. Chips are unfrozen so the new draft re-resolves
  -- against current source rows on first render.
  INSERT INTO public.contracts (
    dealership_id,
    created_by,
    contract_number,
    document_type,
    customer_id,
    car_id,
    sale_price,
    down_payment,
    payment_method,
    notes,
    customer_feedback,
    test_drive_date,
    test_drive_route,
    test_drive_duration,
    test_drive_km_start,
    test_drive_km_end,
    test_drive_interested,
    assigned_agent_id,
    contract_data,
    status,
    body_json,
    body_html
  ) VALUES (
    v_source.dealership_id,
    v_user_id,
    '',
    v_source.document_type,
    v_source.customer_id,
    v_source.car_id,
    v_source.sale_price,
    v_source.down_payment,
    v_source.payment_method,
    v_source.notes,
    v_source.customer_feedback,
    v_source.test_drive_date,
    v_source.test_drive_route,
    v_source.test_drive_duration,
    v_source.test_drive_km_start,
    v_source.test_drive_km_end,
    v_source.test_drive_interested,
    v_source.assigned_agent_id,
    v_source.contract_data,
    'draft',
    public.unfreeze_contract_chips(v_source.body_json),
    v_source.body_html
  ) RETURNING id INTO v_new_id;

  RETURN jsonb_build_object(
    'new_contract_id', v_new_id,
    'source_contract_id', p_contract_id,
    'status', 'draft'
  );
END;
$$;

COMMENT ON FUNCTION public.clone_contract_to_draft(uuid) IS
  'DOC Slice 6: server-side clone of a contract into a fresh draft. Preserves body_json (chips unfrozen), contract_data, customer/car refs. Tenant-gated via profiles.dealership_id (INV-54).';

REVOKE ALL ON FUNCTION public.clone_contract_to_draft(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clone_contract_to_draft(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
