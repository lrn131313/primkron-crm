-- ============================================================================
-- pipeline_update_deal v3 — fix "column reference 'id' is ambiguous" runtime
-- error from v2 (20260427233000).
--
-- Cause: PL/pgSQL RETURNS TABLE column names become local variables in the
-- function scope. v2's `SELECT * INTO v_old FROM public.sales_pipeline
-- WHERE id = p_deal_id` left `id` unqualified, so PostgreSQL could not
-- decide between the OUT column `id` and `sales_pipeline.id` and aborted
-- with 42702 on every call (caught in browser verify on 2026-04-28).
--
-- Fix: alias the lock-read so every reference to a `sales_pipeline` column
-- that shares a name with an OUT parameter is qualified.
--
-- Signature unchanged ⇒ CREATE OR REPLACE.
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
  expected_price NUMERIC,
  notes TEXT,
  source TEXT,
  priority TEXT,
  follow_up_date DATE,
  assigned_to UUID,
  branch_id UUID,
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
  -- INV-54: derive caller dealership from auth.uid().
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT p.dealership_id INTO v_dealership_id
    FROM public.profiles p WHERE p.id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'User has no dealership assigned'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Lock + read previous state inside the same xact.
  -- Aliased so `sp.id` is unambiguous against the OUT column `id`.
  SELECT * INTO v_old
    FROM public.sales_pipeline sp
   WHERE sp.id = p_deal_id
     AND sp.dealership_id = v_dealership_id
     AND sp.deleted_at IS NULL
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

  -- No-op short-circuit: same stage + empty patch ⇒ nothing to write.
  IF NOT v_stage_changes AND (p_patch IS NULL OR p_patch = '{}'::jsonb) THEN
    RETURN QUERY
      SELECT sp.id, sp.deal_name, sp.stage, sp.probability_percentage,
             sp.stage_changed_at, sp.closed_date, sp.loss_reason,
             sp.updated_at, sp.customer_id, sp.car_id,
             sp.expected_price, sp.notes, sp.source, sp.priority,
             sp.follow_up_date, sp.assigned_to, sp.branch_id,
             v_old.stage
        FROM public.sales_pipeline sp
       WHERE sp.id = p_deal_id;
    RETURN;
  END IF;

  IF v_stage_changes THEN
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
    v_probability := CASE WHEN p_patch ? 'probability_percentage'
                          THEN NULLIF(p_patch->>'probability_percentage','')::int
                          ELSE v_old.probability_percentage END;
    v_stage_changed_at := v_old.stage_changed_at;
    v_closed_date      := v_old.closed_date;
    v_loss_reason      := CASE WHEN p_patch ? 'loss_reason'
                                THEN NULLIF(p_patch->>'loss_reason','')
                                ELSE v_old.loss_reason END;
  END IF;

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
              sp.updated_at, sp.customer_id, sp.car_id,
              sp.expected_price, sp.notes, sp.source, sp.priority,
              sp.follow_up_date, sp.assigned_to, sp.branch_id,
              v_old.stage;
END;
$$;

COMMENT ON FUNCTION public.pipeline_update_deal(UUID, JSONB, TEXT, TIMESTAMPTZ) IS
  'Atomic Pipeline write. Owns stage state machine + arbitrary field edits. INV-54 dealership gate. Returns the full PATCHABLE column set so cache merges are exhaustive. No-op (same stage + empty patch) short-circuits without UPDATE. v3: aliased lock-read to disambiguate column id from OUT param id.';
