-- ============================================================================
-- F3 of pipeline refactor — server-side state-machine transition RPC.
--
-- Replaces the client-side pre-read + side-effect calculation + UPDATE round
-- trip with a single SECURITY DEFINER function that:
--   1. Resolves the caller's dealership via auth.uid() → profiles (INV-54).
--   2. Locks the deal FOR UPDATE inside a transaction so concurrent writers
--      can't race the optimistic-lock check.
--   3. Verifies the caller-supplied `expected_updated_at` matches DB state;
--      if not, raises a stale-write error the client renders verbatim.
--   4. Computes stage_changed_at, probability_percentage, closed_date, and
--      loss_reason side-effects in PL/pgSQL (was JS in updateStageMutation).
--   5. UPDATEs the row, which triggers _validate_pipeline_stage_transition
--      (won-deal sale/contract guard from migration 20260427100000) and
--      passes any guard violation back to the caller.
--
-- The existing BEFORE UPDATE trigger fires automatically on the UPDATE inside
-- this function, so won-deal protection still applies even though the RPC
-- itself doesn't call the validator directly.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.pipeline_apply_stage_transition(
  p_deal_id UUID,
  p_new_stage TEXT,
  p_expected_updated_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE(
  id UUID,
  deal_name TEXT,
  stage TEXT,
  probability_percentage INT,
  stage_changed_at TIMESTAMPTZ,
  closed_date DATE,
  loss_reason TEXT,
  updated_at TIMESTAMPTZ,
  customer_id UUID,
  car_id UUID,
  prev_stage TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID;
  v_dealership_id UUID;
  v_old_stage TEXT;
  v_old_closed_date DATE;
  v_old_loss_reason TEXT;
  v_old_updated_at TIMESTAMPTZ;
  v_was_closed BOOLEAN;
  v_is_closed BOOLEAN;
  v_probability INT;
  v_new_closed_date DATE;
  v_new_loss_reason TEXT;
BEGIN
  -- INV-54: derive caller dealership from auth.uid(). Reject anonymous calls
  -- and callers without a dealership assignment so the function can never
  -- touch another tenant's deal even via crafted RPC payloads.
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles
  WHERE profiles.id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership assigned'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Lock + read previous state. FOR UPDATE serializes concurrent stage
  -- changes on the same deal so the lock check below sees the latest write.
  SELECT sp.stage, sp.closed_date, sp.loss_reason, sp.updated_at
    INTO v_old_stage, v_old_closed_date, v_old_loss_reason, v_old_updated_at
    FROM public.sales_pipeline sp
   WHERE sp.id = p_deal_id
     AND sp.dealership_id = v_dealership_id
     AND sp.deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oportunitatea nu a fost găsită sau nu mai este disponibilă.'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Optimistic lock: caller's snapshot must still be current.
  IF p_expected_updated_at IS NOT NULL
     AND v_old_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION
      'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.'
      USING ERRCODE = 'serialization_failure';
  END IF;

  -- No-op transitions are silently accepted (return current row) so the
  -- client doesn't error on a duplicate drag-drop into the same column.
  IF v_old_stage = p_new_stage THEN
    RETURN QUERY
      SELECT sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
             sp.stage_changed_at, sp.closed_date, sp.loss_reason, sp.updated_at,
             sp.customer_id, sp.car_id, v_old_stage
        FROM public.sales_pipeline sp
       WHERE sp.id = p_deal_id;
    RETURN;
  END IF;

  -- Side-effect computation (was JS in updateStageMutation).
  v_was_closed := v_old_stage IN ('castigat', 'pierdut');
  v_is_closed := p_new_stage IN ('castigat', 'pierdut');
  v_probability := CASE p_new_stage
    WHEN 'nou' THEN 10
    WHEN 'contactat' THEN 25
    WHEN 'interesat' THEN 40
    WHEN 'oferta_trimisa' THEN 60
    WHEN 'negociere' THEN 80
    WHEN 'castigat' THEN 100
    WHEN 'pierdut' THEN 0
    ELSE NULL
  END;

  IF v_is_closed AND NOT v_was_closed THEN
    -- First close: stamp today.
    v_new_closed_date := CURRENT_DATE;
    v_new_loss_reason := v_old_loss_reason;
  ELSIF NOT v_is_closed AND v_was_closed THEN
    -- Reopen: clear closed_date; clear loss_reason if leaving 'pierdut'.
    v_new_closed_date := NULL;
    v_new_loss_reason := CASE WHEN v_old_stage = 'pierdut' THEN NULL ELSE v_old_loss_reason END;
  ELSE
    -- closed → closed (castigat ↔ pierdut): keep existing closed_date.
    v_new_closed_date := v_old_closed_date;
    -- castigat after pierdut: clear stale loss_reason text.
    v_new_loss_reason := CASE
      WHEN p_new_stage = 'castigat' AND v_old_stage = 'pierdut' THEN NULL
      ELSE v_old_loss_reason
    END;
  END IF;

  -- Apply. The BEFORE UPDATE trigger from migration 20260427100000 enforces
  -- the won-deal sale/contract guard (and stage validity) automatically.
  RETURN QUERY
    UPDATE public.sales_pipeline sp
       SET stage = p_new_stage,
           probability_percentage = v_probability,
           stage_changed_at = NOW(),
           closed_date = v_new_closed_date,
           loss_reason = v_new_loss_reason
     WHERE sp.id = p_deal_id
       AND sp.dealership_id = v_dealership_id
       AND sp.deleted_at IS NULL
    RETURNING sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
              sp.stage_changed_at, sp.closed_date, sp.loss_reason, sp.updated_at,
              sp.customer_id, sp.car_id, v_old_stage;
END;
$$;

REVOKE ALL ON FUNCTION public.pipeline_apply_stage_transition(UUID, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pipeline_apply_stage_transition(UUID, TEXT, TIMESTAMPTZ) TO authenticated;

COMMENT ON FUNCTION public.pipeline_apply_stage_transition(UUID, TEXT, TIMESTAMPTZ) IS
  'F3: atomic stage transition with optimistic lock + server-side side effects. INV-54 dealership gate via auth.uid() → profiles. Returns prev_stage so the caller can include it in activity logs.';
