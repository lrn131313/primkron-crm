-- =====================================================================
-- review-all 2026-05-09 finding F4 — atomic delete with cascade.
--
-- Background: useDeleteContract orchestrated three sequential ops on
-- the JS client (revert_sold_car_cascade RPC → cars.status='available'
-- → contracts.deleted_at = now()). If the third step failed mid-flight
-- the car was already `available` while the contract was still active,
-- exposing a double-sale window: another agent could sell the same car
-- to a different customer until someone noticed.
--
-- Fix: collapse the whole sequence into one SECURITY DEFINER RPC.
-- Either everything commits or nothing does — the double-sale window
-- closes.
-- =====================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.delete_contract_with_cascade(p_contract_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_dealership_id uuid;
  v_contract record;
  v_was_signed_sales boolean := false;
  v_sales_types text[] := ARRAY['cvcs', 'cvc_cadru'];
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

  -- Lock the contract for the duration of the transaction.
  SELECT id, contract_number, customer_id, car_id, document_type, status, deleted_at
    INTO v_contract
    FROM public.contracts
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Documentul nu a fost găsit' USING ERRCODE = '42704';
  END IF;

  IF v_contract.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'Documentul este deja șters' USING ERRCODE = '42501';
  END IF;

  v_was_signed_sales :=
    v_contract.status = 'signed'
    AND v_contract.car_id IS NOT NULL
    AND v_contract.document_type = ANY(v_sales_types);

  -- ── Reverse cascade for signed sales contracts ────────────────────
  -- Calls the existing revert_sold_car_cascade RPC (SECURITY DEFINER,
  -- enforces its own tenant gate) plus the cars.status flip the JS
  -- caller used to do. Same transaction, so a failure here aborts the
  -- whole delete — the contract stays alive AND the car stays sold.
  IF v_was_signed_sales THEN
    PERFORM public.revert_sold_car_cascade(v_contract.car_id, v_dealership_id);

    UPDATE public.cars
       SET status = 'available'
     WHERE id = v_contract.car_id
       AND dealership_id = v_dealership_id;
  END IF;

  -- ── Soft-delete the contract ──────────────────────────────────────
  UPDATE public.contracts
     SET deleted_at = now()
   WHERE id = p_contract_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;

  RETURN jsonb_build_object(
    'contract_id', p_contract_id,
    'contract_number', v_contract.contract_number,
    'customer_id', v_contract.customer_id,
    'car_id', v_contract.car_id,
    'document_type', v_contract.document_type,
    'was_signed_sales', v_was_signed_sales
  );
END;
$$;

COMMENT ON FUNCTION public.delete_contract_with_cascade(uuid) IS
  'review-all F4 (2026-05-09): atomic soft-delete of a contract. For signed sales contracts, runs the reverse car cascade and flips cars.status=available in the same transaction. Closes the double-sale window the previous JS-orchestrated 3-step delete left open. Tenant-gated via profiles.dealership_id (INV-54).';

REVOKE ALL ON FUNCTION public.delete_contract_with_cascade(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_contract_with_cascade(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
