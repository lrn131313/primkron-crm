-- Extend save_gamification_objectives to also clean up per-agent targets
-- and add get_agent_targets RPC for fetching targets per specific agent

-- ============ 1. Update save_gamification_objectives ============
-- Now handles cleanup of per-agent targets (not just global)

CREATE OR REPLACE FUNCTION save_gamification_objectives(
  p_dealership_id uuid,
  p_period text,
  p_leaderboard_visible boolean,
  p_targets jsonb DEFAULT '[]'::jsonb
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_target jsonb;
  v_period_start date;
  v_period_end date;
  v_agent_ids uuid[];
BEGIN
  -- Verify caller is owner
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'owner'
      AND p.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Only owners can save objectives';
  END IF;

  -- Validate period
  IF p_period NOT IN ('weekly', 'monthly', 'quarterly', 'yearly') THEN
    RAISE EXCEPTION 'Invalid period: %', p_period;
  END IF;

  -- 1. Update dealership settings
  UPDATE public.dealerships
  SET gamification_period = p_period,
      leaderboard_visible = p_leaderboard_visible
  WHERE id = p_dealership_id;

  IF jsonb_array_length(p_targets) = 0 THEN
    RETURN;
  END IF;

  -- Extract period bounds from first target
  v_period_start := ((p_targets->0)->>'period_start')::date;
  v_period_end := ((p_targets->0)->>'period_end')::date;

  -- 2. Delete global targets not in the new payload
  DELETE FROM public.agent_targets
  WHERE dealership_id = p_dealership_id
    AND agent_id IS NULL
    AND period_start = v_period_start
    AND period_end = v_period_end
    AND metric NOT IN (
      SELECT t->>'metric' FROM jsonb_array_elements(p_targets) AS t
      WHERE t->>'agent_id' IS NULL
    );

  -- 3. Collect distinct agent_ids from payload
  SELECT array_agg(DISTINCT (t->>'agent_id')::uuid)
  INTO v_agent_ids
  FROM jsonb_array_elements(p_targets) AS t
  WHERE t->>'agent_id' IS NOT NULL;

  -- 4. Delete per-agent targets not in the new payload (for agents that ARE in the payload)
  IF v_agent_ids IS NOT NULL THEN
    DELETE FROM public.agent_targets
    WHERE dealership_id = p_dealership_id
      AND agent_id = ANY(v_agent_ids)
      AND period_start = v_period_start
      AND period_end = v_period_end
      AND metric NOT IN (
        SELECT t->>'metric' FROM jsonb_array_elements(p_targets) AS t
        WHERE (t->>'agent_id')::uuid = agent_targets.agent_id
      );
  END IF;

  -- 5. Upsert all targets (validate agents first)
  FOR v_target IN SELECT * FROM jsonb_array_elements(p_targets)
  LOOP
    -- Cross-tenant protection for per-agent targets
    IF (v_target->>'agent_id') IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = (v_target->>'agent_id')::uuid AND dealership_id = p_dealership_id
      ) THEN
        RAISE EXCEPTION 'Agent does not belong to this dealership';
      END IF;
    END IF;

    INSERT INTO public.agent_targets (
      dealership_id, agent_id, metric, target_value, period_start, period_end
    ) VALUES (
      p_dealership_id,
      (v_target->>'agent_id')::uuid,
      v_target->>'metric',
      (v_target->>'target_value')::numeric,
      (v_target->>'period_start')::date,
      (v_target->>'period_end')::date
    )
    ON CONFLICT (dealership_id, COALESCE(agent_id, '00000000-0000-0000-0000-000000000000'), metric, period_start)
    DO UPDATE SET
      target_value = EXCLUDED.target_value,
      period_end = EXCLUDED.period_end,
      updated_at = now();
  END LOOP;
END;
$$;

-- ============ 2. RPC: get_agent_targets ============
-- Fetch targets for a specific agent in a given period

CREATE OR REPLACE FUNCTION get_agent_targets(
  p_dealership_id uuid,
  p_agent_id uuid,
  p_period_start date,
  p_period_end date
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result json;
BEGIN
  -- Verify caller is owner
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'owner'
      AND p.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Only owners can view agent targets';
  END IF;

  -- Return agent-specific targets for the given period
  SELECT json_object_agg(metric, target_value)
  INTO v_result
  FROM public.agent_targets
  WHERE dealership_id = p_dealership_id
    AND agent_id = p_agent_id
    AND period_start = p_period_start
    AND period_end = p_period_end;

  RETURN coalesce(v_result, '{}'::json);
END;
$$;

REVOKE EXECUTE ON FUNCTION get_agent_targets(uuid, uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_agent_targets(uuid, uuid, date, date) TO authenticated;
