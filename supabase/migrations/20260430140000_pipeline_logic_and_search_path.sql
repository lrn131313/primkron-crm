-- =============================================================================
-- PIPE-X1, A1, A2 + PIPE-S1, S3, S4 — pipeline_update_deal v4 + activity-log
-- trigger + stage-history trigger.
--
-- Slice 3 of 4. Each function is touched ONCE across the whole audit, so
-- the search_path bumps (S1/S3/S4) ride along with the logic fixes
-- (X1/A1/A2). Rationale per finding lives in audit_findings_register.md.
--
-- ── pipeline_update_deal v4 ─────────────────────────────────────────────────
--   PIPE-X1 fix (logic, MED-HIGH)
--     v3's stage-machine block discarded `loss_reason` from p_patch on
--     every stage-change call. The "mark as lost + give reason" UI flow
--     dropped the user's input. v4 extracts `v_patched_loss` from p_patch
--     before the IF and feeds it into both the stage-change branches and
--     the no-stage-change branch. Behaviour for non-patched calls is
--     unchanged.
--   PIPE-S1 fix (hardening)
--     `SET search_path = public, pg_temp`. Body already qualifies
--     `public.profiles` and `public.sales_pipeline`, `auth.uid()` is
--     auth-qualified — no other reads.
--
-- ── _pipeline_activity_log_trigger v2 ───────────────────────────────────────
--   PIPE-A1 fix (observability, MED)
--     v1's "anything else generic update" branch compared 11 columns via
--     `IS DISTINCT FROM`; `branch_id` was missing. A user-meaningful branch
--     change wrote to sales_pipeline (via the RPC v3 SET clause) but never
--     produced a `deal_updated` activity row. v2 adds branch_id to the
--     diff tuple. Length: 12 columns.
--   PIPE-S3 fix (hardening)
--     `SET search_path = public, pg_temp`. All relation reads schema-
--     qualified.
--
-- ── record_deal_stage_transition v2 ─────────────────────────────────────────
--   PIPE-A2 fix (consistency)
--     v1 inserted a `deal_stage_history` row regardless of `auth.uid()` —
--     service-role / cron writes wrote rows with `changed_by = NULL`. The
--     activity-log trigger (`_pipeline_activity_log_trigger`) early-returns
--     on NULL auth.uid() in the same scenario, so the two history streams
--     diverged. v2 mirrors the activity-log behaviour: bail out on NULL
--     auth.uid(). Either both streams record service-role writes (with
--     null author) or neither does — pick the latter for consistency.
--   PIPE-S4 fix (hardening)
--     `SET search_path = public, pg_temp`. Both reads/writes qualified.
-- =============================================================================

-- ── pipeline_update_deal v4 ─────────────────────────────────────────────────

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
SET search_path = public, pg_temp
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
  v_patched_loss_provided BOOLEAN;   -- ← PIPE-X1: did p_patch carry loss_reason?
  v_patched_loss TEXT;               -- ← PIPE-X1: its (NULLIF-normalized) value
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

  -- PIPE-X1: extract loss_reason from p_patch ONCE so it can flow into the
  -- stage-machine branches AND the no-stage-change branch. Tracking the
  -- "key was present" bit separately so the branches can choose to honour
  -- the patch even when the value is the empty string.
  v_patched_loss_provided := p_patch ? 'loss_reason';
  v_patched_loss := CASE WHEN v_patched_loss_provided
                          THEN NULLIF(p_patch->>'loss_reason','')
                          ELSE NULL END;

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

    -- PIPE-X1 logic: prefer p_patch's loss_reason where it's semantically
    -- coherent with the new stage, fall back to the old value otherwise.
    --
    --   * Entering a closed stage from open (`v_is_closed AND NOT v_was_closed`):
    --       'castigat' → reason should be NULL (won deal — no loss)
    --       'pierdut' → use patched reason if provided, else preserve OLD
    --   * Leaving a closed stage (`NOT v_is_closed AND v_was_closed`):
    --       reason should be NULL when leaving 'pierdut' (no longer lost),
    --       preserved when leaving 'castigat' (won-then-still-tracking)
    --   * Hopping between two closed stages (castigat ↔ pierdut):
    --       castigat → pierdut: use patched reason if provided
    --       pierdut → castigat: clear reason (no longer lost)
    --   * Two non-closed stages: closed_date doesn't change, loss_reason
    --     follows the patch if provided, else stays.
    IF v_is_closed AND NOT v_was_closed THEN
      v_closed_date := CURRENT_DATE;
      IF p_new_stage = 'castigat' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    ELSIF NOT v_is_closed AND v_was_closed THEN
      v_closed_date := NULL;
      IF v_old.stage = 'pierdut' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    ELSE
      -- Two non-closed stages OR castigat↔pierdut hop.
      v_closed_date := v_old.closed_date;
      IF p_new_stage = 'castigat' THEN
        v_loss_reason := NULL;
      ELSIF v_patched_loss_provided THEN
        v_loss_reason := v_patched_loss;
      ELSE
        v_loss_reason := v_old.loss_reason;
      END IF;
    END IF;
  ELSE
    v_probability := CASE WHEN p_patch ? 'probability_percentage'
                          THEN NULLIF(p_patch->>'probability_percentage','')::int
                          ELSE v_old.probability_percentage END;
    v_stage_changed_at := v_old.stage_changed_at;
    v_closed_date      := v_old.closed_date;
    v_loss_reason      := CASE WHEN v_patched_loss_provided
                                THEN v_patched_loss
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
  'v4: PIPE-X1 + PIPE-S1. loss_reason from p_patch is now consulted on stage-change calls (v3 silently dropped it). search_path locked to public, pg_temp. Behaviour identical to v3 for callers that do not pass loss_reason in p_patch.';

-- ── _pipeline_activity_log_trigger v2 ───────────────────────────────────────

CREATE OR REPLACE FUNCTION public._pipeline_activity_log_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
  v_user_name TEXT;
  v_action_type TEXT;
  v_description TEXT;
  v_metadata JSONB := NULL;
  v_old_stage TEXT;
  v_new_stage TEXT;
  v_stage_label TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(p.full_name, 'Utilizator')
    INTO v_user_name
    FROM public.profiles p
   WHERE p.id = v_user_id;

  IF TG_OP = 'INSERT' THEN
    v_action_type := 'deal_created';
    v_description := 'Oportunitate creată: ' || COALESCE(NEW.deal_name, '');
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      v_action_type := 'deal_deleted';
      v_description := 'Oportunitate ștearsă: ' || COALESCE(OLD.deal_name, '');
    ELSIF OLD.stage IS DISTINCT FROM NEW.stage THEN
      v_action_type := 'deal_stage_changed';
      v_old_stage := COALESCE(OLD.stage, 'necunoscut');
      v_new_stage := COALESCE(NEW.stage, 'necunoscut');
      v_stage_label := CASE v_new_stage
        WHEN 'nou' THEN 'Nou'
        WHEN 'contactat' THEN 'Contactat'
        WHEN 'interesat' THEN 'Interesat'
        WHEN 'oferta_trimisa' THEN 'Ofertă trimisă'
        WHEN 'negociere' THEN 'Negociere'
        WHEN 'castigat' THEN 'Câștigat'
        WHEN 'pierdut' THEN 'Pierdut'
        ELSE v_new_stage
      END;
      v_description := 'Oportunitate actualizată: ' || v_stage_label;
      v_metadata := jsonb_build_object('old_stage', v_old_stage, 'new_stage', v_new_stage);
    -- PIPE-A1: branch_id added to the diff tuple. v1 had 11 columns; this
    -- has 12. A user-meaningful branch change now produces a deal_updated
    -- activity row instead of being silently dropped.
    ELSIF (NEW.deal_name, NEW.expected_price, NEW.probability_percentage,
           NEW.notes, NEW.source, NEW.priority, NEW.customer_id, NEW.car_id,
           NEW.assigned_to, NEW.follow_up_date, NEW.loss_reason, NEW.branch_id)
       IS DISTINCT FROM
          (OLD.deal_name, OLD.expected_price, OLD.probability_percentage,
           OLD.notes, OLD.source, OLD.priority, OLD.customer_id, OLD.car_id,
           OLD.assigned_to, OLD.follow_up_date, OLD.loss_reason, OLD.branch_id)
    THEN
      v_action_type := 'deal_updated';
      v_description := 'Oportunitate actualizată: ' || COALESCE(NEW.deal_name, '');
    ELSE
      RETURN NEW;
    END IF;
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  BEGIN
    INSERT INTO public.activity_log (
      dealership_id, user_id, user_name,
      action_type, entity_type, entity_id,
      customer_id, car_id,
      description, metadata
    ) VALUES (
      COALESCE(NEW.dealership_id, OLD.dealership_id),
      v_user_id,
      v_user_name,
      v_action_type,
      'sales_pipeline',
      COALESCE(NEW.id, OLD.id),
      COALESCE(NEW.customer_id, OLD.customer_id),
      COALESCE(NEW.car_id, OLD.car_id),
      v_description,
      v_metadata
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'pipeline activity log insert failed: %', SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- ── record_deal_stage_transition v2 ─────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.record_deal_stage_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID;
BEGIN
  -- PIPE-A2: align NULL auth.uid() handling with _pipeline_activity_log_trigger.
  -- Previously we wrote a `changed_by = NULL` row for every service-role /
  -- cron stage change while the activity-log trigger early-returned, so the
  -- two history streams diverged. Picking the bail-out side because it
  -- matches the activity log and avoids no-author rows in deal_stage_history
  -- (which the UI doesn't render gracefully today).
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Close previous open entry for this deal (matched by stage to be precise).
  UPDATE public.deal_stage_history
     SET exited_at = NOW()
   WHERE deal_id = NEW.id
     AND exited_at IS NULL
     AND stage = OLD.stage;

  INSERT INTO public.deal_stage_history (deal_id, stage, entered_at, changed_by, dealership_id)
  VALUES (NEW.id, NEW.stage, NOW(), v_user_id, NEW.dealership_id);

  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';
