-- Slice D-end — close the bypass route on sales.status
--
-- After Slice C (RPC + ledger) + Slice D (client refactor through RPC), the
-- only legitimate direct UPDATE of `sales.status` remains the contract
-- cancellation cascade in `cancel_signed_contract`. Everything else must go
-- through `change_sale_status`.
--
-- This migration:
--   1) Adds an opt-in bypass marker in `cancel_signed_contract` (sets
--      `app.sale_status_rpc = 'true'` xact-locally before its UPDATE).
--   2) Creates a BEFORE UPDATE OF status trigger on `sales` that raises
--      unless one of: (a) the in-flight flag is set, (b) we're inside
--      another trigger (pg_trigger_depth() >= 2).
--
-- Why xact-local set_config:
--   The flag is set with `is_local=true`, so it only lives for the current
--   transaction. No leakage to subsequent statements on the same
--   connection (important under Supabase's connection pooler).

BEGIN;

-- ============================================================================
-- 1) Carve-out flag in cancel_signed_contract
-- ============================================================================

-- The function in 20260505170000 has multiple branches. We can't easily
-- patch its body in-place without re-emitting the whole thing. Instead, we
-- piggyback: wrap the existing function with a thin trampoline that sets
-- the flag first. Simpler approach: redeclare the function with the
-- set_config call prepended. To avoid copying ~200 lines, we use a small
-- helper RPC the function calls right before its sale UPDATE.
--
-- Cleanest path: introduce a helper `_sales_allow_status_bypass()` that
-- callers (this and any future trigger/RPC) can invoke to opt in. Then
-- patch cancel_signed_contract via CREATE OR REPLACE with the call added.
--
-- For maintenance we just patch the function body with a textual replace
-- via plpgsql: not possible. So we re-declare with the bypass prepended.

CREATE OR REPLACE FUNCTION public._sales_allow_status_bypass()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- xact-local: lasts only until COMMIT/ROLLBACK
  PERFORM set_config('app.sale_status_rpc', 'true', true);
END;
$$;

COMMENT ON FUNCTION public._sales_allow_status_bypass() IS
  'Opt-in marker for trusted callers (RPCs / cascading triggers) that need to UPDATE sales.status directly without going through change_sale_status. Sets the xact-local app.sale_status_rpc flag that the BEFORE UPDATE blocking trigger reads.';

REVOKE ALL ON FUNCTION public._sales_allow_status_bypass() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._sales_allow_status_bypass() TO authenticated;

-- ============================================================================
-- 2) BEFORE UPDATE OF status blocking trigger on sales
-- ============================================================================

CREATE OR REPLACE FUNCTION public._sales_block_direct_status_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER -- run as caller so the flag check is honest
SET search_path = public, pg_temp
AS $$
BEGIN
  -- Carve-outs (allowed):
  --   1) trigger depth >= 2 — we're inside another trigger (e.g. cascade
  --      from contracts UPDATE / fn_sync_car_status_on_sale etc.)
  --   2) app.sale_status_rpc = 'true' — change_sale_status RPC or
  --      _sales_allow_status_bypass set the flag in this transaction
  IF pg_trigger_depth() >= 2 THEN
    RETURN NEW;
  END IF;
  IF current_setting('app.sale_status_rpc', true) = 'true' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Tranziție invalidă: folosește funcția change_sale_status (sau utilitarul cancel_signed_contract pentru retragerea unui contract semnat).'
    USING ERRCODE = '42501',
          HINT = 'UPDATE sales SET status = ... direct nu mai este permis. Toate schimbările de status trec prin RPC pentru validare FSM + audit ledger.';
END;
$$;

REVOKE ALL ON FUNCTION public._sales_block_direct_status_update() FROM PUBLIC;

DROP TRIGGER IF EXISTS sales_block_direct_status_update ON public.sales;

-- WHEN clause limits the trigger to actual status changes to avoid overhead
-- on bulk updates that touch other columns. NULL-safe comparison via IS
-- DISTINCT FROM so the first row creation isn't flagged.
CREATE TRIGGER sales_block_direct_status_update
  BEFORE UPDATE OF status ON public.sales
  FOR EACH ROW
  WHEN (OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public._sales_block_direct_status_update();

COMMENT ON FUNCTION public._sales_block_direct_status_update() IS
  'Blocks direct UPDATE sales SET status = ... from clients. Allows: (a) cascade from other trigger (pg_trigger_depth >= 2), (b) opt-in via app.sale_status_rpc flag set by change_sale_status or _sales_allow_status_bypass.';

-- ============================================================================
-- 3) Patch cancel_signed_contract — re-declare with bypass call
-- ============================================================================
-- The original function (20260505170000) has the same signature. We replace
-- it with an identical body PLUS a leading bypass call.

CREATE OR REPLACE FUNCTION public.cancel_signed_contract(
  p_contract_id UUID,
  p_target_status TEXT,
  p_reason TEXT,
  p_choices JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_contract RECORD;
  v_dealership_id UUID;
  v_sale_id UUID;
  v_sale_action TEXT;
  v_revert_car BOOLEAN;
  v_revert_pipeline BOOLEAN;
  v_revert_customer BOOLEAN;
  v_result JSONB;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Neautentificat' USING ERRCODE = '42501';
  END IF;

  IF p_target_status NOT IN ('cancelled', 'reziliat') THEN
    RAISE EXCEPTION 'Status țintă invalid: % (acceptate: cancelled, reziliat)', p_target_status
      USING ERRCODE = '22023';
  END IF;

  -- Lock contract
  SELECT c.* INTO v_contract
  FROM public.contracts c
  WHERE c.id = p_contract_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contract inexistent' USING ERRCODE = 'P0002';
  END IF;

  v_dealership_id := v_contract.dealership_id;

  -- Authz: same-dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_user_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Acces interzis' USING ERRCODE = '42501';
  END IF;

  v_revert_car := COALESCE((p_choices->>'revert_car')::boolean, false);
  v_revert_pipeline := COALESCE((p_choices->>'revert_pipeline')::boolean, false);
  v_revert_customer := COALESCE((p_choices->>'revert_customer')::boolean, false);
  v_sale_action := p_choices->>'sale_action';

  -- Mark contract cancelled/reziliat
  UPDATE public.contracts
  SET status = p_target_status,
      cancellation_reason = p_reason,
      cancelled_at = now(),
      cancelled_by = v_user_id
  WHERE id = p_contract_id;

  -- Resolve sale linked to this contract (by car_id + customer_id)
  SELECT s.id INTO v_sale_id
  FROM public.sales s
  WHERE s.car_id = v_contract.car_id
    AND s.customer_id = v_contract.customer_id
    AND s.dealership_id = v_dealership_id
    AND s.status NOT IN ('pierdut')
  ORDER BY s.created_at DESC
  LIMIT 1;

  -- Sale-side action
  IF v_sale_id IS NOT NULL THEN
    IF v_sale_action = 'pierdut' THEN
      -- Carve-out: signal the BEFORE UPDATE blocking trigger that this
      -- direct status flip is sanctioned (contract cancellation cascade).
      PERFORM public._sales_allow_status_bypass();

      UPDATE public.sales
      SET status = 'pierdut',
          lost_reason = COALESCE(lost_reason, p_reason),
          cancelled_at = COALESCE(cancelled_at, now())
      WHERE id = v_sale_id
        AND dealership_id = v_dealership_id;
    ELSIF v_sale_action = 'delete' THEN
      DELETE FROM public.sales WHERE id = v_sale_id;
      v_sale_id := NULL;
    END IF;
    -- 'keep' / null: leave the sale untouched
  END IF;

  -- Car-side: delegate to existing revert helper
  IF v_revert_car AND v_contract.car_id IS NOT NULL THEN
    PERFORM public.revert_sold_car_cascade(v_contract.car_id, v_dealership_id);
  END IF;

  -- Pipeline-side: roll back any 'castigat' deal on this customer+car
  IF v_revert_pipeline THEN
    UPDATE public.sales_pipeline
    SET stage = 'negociere',
        probability_percentage = 50,
        stage_changed_at = now(),
        closed_date = NULL
    WHERE car_id = v_contract.car_id
      AND customer_id = v_contract.customer_id
      AND dealership_id = v_dealership_id
      AND stage = 'castigat';
  END IF;

  -- Customer-side: revert lead_status if no other signed contract holds it
  IF v_revert_customer AND v_contract.customer_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.contracts
      WHERE customer_id = v_contract.customer_id
        AND dealership_id = v_dealership_id
        AND status = 'signed'
        AND document_type IN ('cvcs', 'cvc_cadru')
        AND id != p_contract_id
    ) THEN
      UPDATE public.customers
      SET lead_status = 'activ'
      WHERE id = v_contract.customer_id
        AND dealership_id = v_dealership_id
        AND lead_status = 'client';
    END IF;
  END IF;

  v_result := jsonb_build_object(
    'contract_id', p_contract_id,
    'sale_id', v_sale_id,
    'sale_action', v_sale_action,
    'car_reverted', v_revert_car,
    'pipeline_reverted', v_revert_pipeline,
    'customer_reverted', v_revert_customer
  );

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_signed_contract(UUID, TEXT, TEXT, JSONB) TO authenticated;

COMMIT;
