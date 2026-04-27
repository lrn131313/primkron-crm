-- ============================================================================
-- F4 of pipeline refactor — server-side activity logging via trigger.
--
-- Replaces the four hand-rolled `logActivity({ actionType: 'deal_*' })` calls
-- in usePipelineMutations (one per mutation: create / update / stage_changed /
-- deleted) with a single AFTER trigger on `sales_pipeline` that infers the
-- action type from TG_OP + the OLD/NEW row diff:
--
--   INSERT                                  → 'deal_created'
--   UPDATE: deleted_at IS NULL → NOT NULL   → 'deal_deleted' (soft delete)
--   UPDATE: stage changed                   → 'deal_stage_changed'
--   UPDATE: anything else                   → 'deal_updated'
--
-- Identity (dealership_id, user_id, user_name) is read from auth.uid() →
-- profiles, identical to the public.log_activity RPC. SECURITY DEFINER so
-- it can INSERT into activity_log even though the `authenticated` role
-- has no direct INSERT privilege on that table.
--
-- The trigger NEVER raises: any failure is RAISE WARNING-ed and the parent
-- transaction is allowed to commit. That preserves the "fire-and-forget"
-- semantics of the old client-side logActivity (which just console.warn-ed
-- on RPC failure) — losing an activity log row should never block a deal
-- write.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._pipeline_activity_log_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
  -- Anonymous writes don't get a log entry — RLS should already reject them
  -- but bail-out keeps the trigger from raising on edge cases (e.g. service
  -- role doing migrations).
  IF v_user_id IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT COALESCE(p.full_name, 'Utilizator')
    INTO v_user_name
    FROM public.profiles p
   WHERE p.id = v_user_id;

  -- Determine action_type + description.
  IF TG_OP = 'INSERT' THEN
    v_action_type := 'deal_created';
    v_description := 'Oportunitate creată: ' || COALESCE(NEW.deal_name, '');
  ELSIF TG_OP = 'UPDATE' THEN
    -- Soft delete (deleted_at flipped from NULL → NOT NULL)
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      v_action_type := 'deal_deleted';
      v_description := 'Oportunitate ștearsă: ' || COALESCE(OLD.deal_name, '');
    -- Stage change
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
    -- Anything else is treated as a generic update.
    -- Skip rows where only updated_at changed (UPDATE noop pings) by
    -- checking every column we care about. Cheap shortcut: if the row
    -- equals OLD for the user-meaningful columns, skip.
    ELSIF (NEW.deal_name, NEW.expected_price, NEW.probability_percentage,
           NEW.notes, NEW.source, NEW.priority, NEW.customer_id, NEW.car_id,
           NEW.assigned_to, NEW.follow_up_date, NEW.loss_reason)
       IS DISTINCT FROM
          (OLD.deal_name, OLD.expected_price, OLD.probability_percentage,
           OLD.notes, OLD.source, OLD.priority, OLD.customer_id, OLD.car_id,
           OLD.assigned_to, OLD.follow_up_date, OLD.loss_reason) THEN
      v_action_type := 'deal_updated';
      v_description := 'Oportunitate actualizată: ' || COALESCE(NEW.deal_name, '');
    ELSE
      -- No user-meaningful change (only updated_at / stage_changed_at moved)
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
    -- Never block the parent transaction on an activity-log failure.
    RAISE WARNING 'pipeline activity log insert failed: %', SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS pipeline_activity_log ON public.sales_pipeline;

CREATE TRIGGER pipeline_activity_log
  AFTER INSERT OR UPDATE ON public.sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION public._pipeline_activity_log_trigger();

COMMENT ON TRIGGER pipeline_activity_log ON public.sales_pipeline IS
  'F4: server-side activity logging. Replaces 4 client-side logActivity() calls in usePipelineMutations. Identity from auth.uid() → profiles. Never raises (logs warning on failure).';
