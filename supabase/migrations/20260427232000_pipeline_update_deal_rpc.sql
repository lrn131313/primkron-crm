-- ============================================================================
-- Pipeline write-path consolidation — single SECURITY DEFINER RPC for both
-- stage transitions AND arbitrary field edits. Replaces the kanban-only
-- pipeline_apply_stage_transition (F3) and absorbs the form-edit path that
-- previously ran a duplicate state machine in JS (INV-55 violation).
--
-- Why one RPC instead of two:
--   - One source of truth for the state machine (probability defaults,
--     stage_changed_at, closed_date, loss_reason). Two code paths drift.
--   - Single-round-trip atomicity for "change stage + edit fields" form
--     submissions. Splitting would race against concurrent writers.
--   - Same dealership gate (INV-54) and optimistic-lock contract everywhere.
--
-- Editable columns are explicitly enumerated to prevent privilege escalation
-- via crafted patches (id, dealership_id, created_at, deleted_at and timing
-- columns are never writable through this RPC).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.pipeline_update_deal(
  p_deal_id              UUID,
  p_patch                JSONB DEFAULT '{}'::jsonb,
  p_new_stage            TEXT DEFAULT NULL,
  p_expected_updated_at  TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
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
  v_old RECORD;
  v_stage_changes BOOLEAN;
  v_was_closed BOOLEAN;
  v_is_closed BOOLEAN;
  v_new_stage TEXT;
  v_probability INT;
  v_stage_changed_at TIMESTAMPTZ;
  v_closed_date DATE;
  v_loss_reason TEXT;
BEGIN
  -- INV-54: derive caller dealership from auth.uid(); reject anonymous
  -- callers and accounts without a profile/dealership assignment.
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership assigned'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Lock + read previous state inside the same xact.
  SELECT * INTO v_old
    FROM public.sales_pipeline
   WHERE id = p_deal_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oportunitatea nu a fost găsită sau nu mai este disponibilă.'
      USING ERRCODE = 'no_data_found';
  END IF;

  -- Optimistic lock — caller's snapshot must still be current.
  IF p_expected_updated_at IS NOT NULL
     AND v_old.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION
      'Oportunitatea a fost modificată de altcineva. Te rugăm să reîncarci pagina.'
      USING ERRCODE = 'serialization_failure';
  END IF;

  v_stage_changes := p_new_stage IS NOT NULL
                     AND p_new_stage IS DISTINCT FROM v_old.stage;
  v_new_stage := COALESCE(p_new_stage, v_old.stage);

  IF v_stage_changes THEN
    -- State machine owns probability / stage_changed_at / closed_date /
    -- loss_reason whenever the stage flips. Keep these probabilities in
    -- lockstep with PIPELINE_STAGES in src/hooks/usePipeline.ts.
    v_was_closed := v_old.stage IN ('castigat', 'pierdut');
    v_is_closed  := p_new_stage IN ('castigat', 'pierdut');
    v_probability := CASE p_new_stage
      WHEN 'nou'            THEN 10
      WHEN 'contactat'      THEN 25
      WHEN 'interesat'      THEN 40
      WHEN 'oferta_trimisa' THEN 60
      WHEN 'negociere'      THEN 80
      WHEN 'castigat'       THEN 100
      WHEN 'pierdut'        THEN 0
      ELSE NULL
    END;
    v_stage_changed_at := NOW();

    IF v_is_closed AND NOT v_was_closed THEN
      v_closed_date := CURRENT_DATE;
      v_loss_reason := v_old.loss_reason;
    ELSIF NOT v_is_closed AND v_was_closed THEN
      v_closed_date := NULL;
      v_loss_reason := CASE WHEN v_old.stage = 'pierdut'
                            THEN NULL ELSE v_old.loss_reason END;
    ELSE
      v_closed_date := v_old.closed_date;
      v_loss_reason := CASE
        WHEN p_new_stage = 'castigat' AND v_old.stage = 'pierdut' THEN NULL
        ELSE v_old.loss_reason
      END;
    END IF;
  ELSE
    -- Stage unchanged — patch may freely override probability/loss_reason
    -- for in-stage edits (e.g. user notes a loss reason while pierdut).
    v_probability := CASE WHEN p_patch ? 'probability_percentage'
                          THEN NULLIF(p_patch->>'probability_percentage','')::int
                          ELSE v_old.probability_percentage END;
    v_stage_changed_at := v_old.stage_changed_at;
    v_closed_date      := v_old.closed_date;
    v_loss_reason      := CASE WHEN p_patch ? 'loss_reason'
                                THEN NULLIF(p_patch->>'loss_reason','')
                                ELSE v_old.loss_reason END;
  END IF;

  -- Apply atomic UPDATE. Only the columns listed below can be modified
  -- through this RPC; everything else (id, dealership_id, created_at,
  -- updated_at-via-trigger, deleted_at) is intentionally non-writable.
  -- The BEFORE UPDATE trigger from migration 20260427100000 still fires
  -- and enforces the won-deal sale/contract guard.
  RETURN QUERY
    UPDATE public.sales_pipeline sp
       SET deal_name      = COALESCE(NULLIF(p_patch->>'deal_name',''), sp.deal_name),
           customer_id    = COALESCE(NULLIF(p_patch->>'customer_id','')::uuid, sp.customer_id),
           car_id         = CASE WHEN p_patch ? 'car_id'
                                 THEN NULLIF(p_patch->>'car_id','')::uuid
                                 ELSE sp.car_id END,
           expected_price = CASE WHEN p_patch ? 'expected_price'
                                 THEN NULLIF(p_patch->>'expected_price','')::numeric
                                 ELSE sp.expected_price END,
           assigned_to    = COALESCE(NULLIF(p_patch->>'assigned_to','')::uuid, sp.assigned_to),
           notes          = CASE WHEN p_patch ? 'notes'
                                 THEN NULLIF(p_patch->>'notes','')
                                 ELSE sp.notes END,
           source         = CASE WHEN p_patch ? 'source'
                                 THEN NULLIF(p_patch->>'source','')
                                 ELSE sp.source END,
           priority       = CASE WHEN p_patch ? 'priority'
                                 THEN NULLIF(p_patch->>'priority','')
                                 ELSE sp.priority END,
           follow_up_date = CASE WHEN p_patch ? 'follow_up_date'
                                 THEN NULLIF(p_patch->>'follow_up_date','')::date
                                 ELSE sp.follow_up_date END,
           branch_id      = CASE WHEN p_patch ? 'branch_id'
                                 THEN NULLIF(p_patch->>'branch_id','')::uuid
                                 ELSE sp.branch_id END,
           stage                  = v_new_stage,
           probability_percentage = v_probability,
           stage_changed_at       = v_stage_changed_at,
           closed_date            = v_closed_date,
           loss_reason            = v_loss_reason
     WHERE sp.id = p_deal_id
       AND sp.dealership_id = v_dealership_id
       AND sp.deleted_at IS NULL
    RETURNING sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
              sp.stage_changed_at, sp.closed_date, sp.loss_reason,
              sp.updated_at, sp.customer_id, sp.car_id, v_old.stage;
END;
$$;

REVOKE ALL ON FUNCTION public.pipeline_update_deal(UUID, JSONB, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pipeline_update_deal(UUID, JSONB, TEXT, TIMESTAMPTZ) TO authenticated;

COMMENT ON FUNCTION public.pipeline_update_deal(UUID, JSONB, TEXT, TIMESTAMPTZ) IS
  'Atomic Pipeline write — owns stage state machine + arbitrary field edits. Replaces pipeline_apply_stage_transition (kanban-only). INV-54 dealership gate, INV-55 single source of truth for state machine.';

-- Drop the superseded single-purpose RPC. All call sites are migrated to
-- pipeline_update_deal.
DROP FUNCTION IF EXISTS public.pipeline_apply_stage_transition(UUID, TEXT, TIMESTAMPTZ);
