-- Gamification optimizations:
-- 1. get_current_targets RPC — fetch existing targets for pre-population
-- 2. save_gamification_objectives — atomic save (settings + targets in 1 transaction)
-- 3. get_leaderboard — GROUP BY rewrite (eliminate N+1 correlated subqueries)
-- 4. award_leaderboard_achievement — pg_cron batch job for leaderboard_1

-- ============ 1. RPC: get_current_targets ============

CREATE OR REPLACE FUNCTION get_current_targets(
  p_dealership_id uuid,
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
    RAISE EXCEPTION 'Only owners can view targets';
  END IF;

  -- Return global targets (agent_id IS NULL) for the given period
  SELECT json_object_agg(metric, target_value)
  INTO v_result
  FROM public.agent_targets
  WHERE dealership_id = p_dealership_id
    AND agent_id IS NULL
    AND period_start = p_period_start
    AND period_end = p_period_end;

  RETURN coalesce(v_result, '{}'::json);
END;
$$;

REVOKE EXECUTE ON FUNCTION get_current_targets(uuid, date, date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_current_targets(uuid, date, date) TO authenticated;

-- ============ 2. RPC: save_gamification_objectives (atomic) ============

CREATE OR REPLACE FUNCTION save_gamification_objectives(
  p_dealership_id uuid,
  p_period text,
  p_leaderboard_visible boolean,
  p_targets jsonb DEFAULT '[]'::jsonb
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_target jsonb;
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

  -- 2. Delete targets not in the new payload for this period (global targets only)
  -- This ensures removed targets don't persist
  IF jsonb_array_length(p_targets) > 0 THEN
    DELETE FROM public.agent_targets
    WHERE dealership_id = p_dealership_id
      AND agent_id IS NULL
      AND period_start = ((p_targets->0)->>'period_start')::date
      AND period_end = ((p_targets->0)->>'period_end')::date
      AND metric NOT IN (
        SELECT t->>'metric' FROM jsonb_array_elements(p_targets) AS t
        WHERE t->>'agent_id' IS NULL
      );
  END IF;

  -- 3. Upsert all targets (validate agents first)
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

REVOKE EXECUTE ON FUNCTION save_gamification_objectives(uuid, text, boolean, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION save_gamification_objectives(uuid, text, boolean, jsonb) TO authenticated;

-- ============ 3. Leaderboard: GROUP BY rewrite ============

CREATE OR REPLACE FUNCTION get_leaderboard(
  p_dealership_id uuid,
  p_metric text,
  p_period_start date,
  p_period_end date
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result json;
  v_leaderboard_visible boolean;
  v_caller_id uuid;
  v_period_start_ts timestamptz;
  v_period_end_ts timestamptz;
BEGIN
  v_caller_id := auth.uid();

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT leaderboard_visible INTO v_leaderboard_visible
  FROM public.dealerships WHERE id = p_dealership_id;

  v_period_start_ts := p_period_start::date AT TIME ZONE 'Europe/Bucharest';
  v_period_end_ts := (p_period_end + 1)::date AT TIME ZONE 'Europe/Bucharest';

  -- Pre-aggregate metrics with GROUP BY (one scan per table, not per agent)
  WITH agents AS (
    SELECT p.id AS agent_id, p.full_name, p.avatar_url,
           p.id = v_caller_id AS is_current
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'agent'
    WHERE p.dealership_id = p_dealership_id AND p.is_active = true
  ),
  sales_agg AS (
    SELECT s.agent_id,
           count(*) AS sales_count,
           coalesce(sum(s.sale_price), 0) AS revenue
    FROM public.sales s
    WHERE s.dealership_id = p_dealership_id
      AND s.status != 'cancelled'
      AND s.created_at >= v_period_start_ts
      AND s.created_at < v_period_end_ts
    GROUP BY s.agent_id
  ),
  td_agg AS (
    SELECT td.assigned_agent_id AS agent_id, count(*) AS td_count
    FROM public.test_drives td
    WHERE td.dealership_id = p_dealership_id
      AND td.status = 'completed'
      AND td.test_drive_date >= v_period_start_ts
      AND td.test_drive_date < v_period_end_ts
    GROUP BY td.assigned_agent_id
  ),
  deals_agg AS (
    SELECT sp.assigned_to AS agent_id, count(*) AS deals_won
    FROM public.sales_pipeline sp
    WHERE sp.dealership_id = p_dealership_id
      AND sp.stage = 'castigat'
      AND sp.closed_date >= p_period_start
      AND sp.closed_date <= p_period_end
    GROUP BY sp.assigned_to
  ),
  customers_agg AS (
    SELECT c.added_by AS agent_id, count(*) AS new_customers
    FROM public.customers c
    WHERE c.dealership_id = p_dealership_id
      AND c.created_at >= v_period_start_ts
      AND c.created_at < v_period_end_ts
    GROUP BY c.added_by
  ),
  tasks_agg AS (
    SELECT t.assigned_to AS agent_id,
           CASE WHEN count(*) > 0
             THEN round((count(*) FILTER (WHERE t.status = 'completed')::numeric / count(*)) * 100, 1)
             ELSE 0
           END AS task_rate
    FROM public.tasks t
    WHERE t.dealership_id = p_dealership_id
      AND t.created_at >= v_period_start_ts
      AND t.created_at < v_period_end_ts
    GROUP BY t.assigned_to
  ),
  agent_metrics AS (
    SELECT
      a.agent_id, a.full_name, a.avatar_url, a.is_current,
      CASE p_metric
        WHEN 'sales_count' THEN coalesce(sa.sales_count, 0)
        WHEN 'revenue' THEN coalesce(sa.revenue, 0)
        WHEN 'test_drives_completed' THEN coalesce(td.td_count, 0)
        WHEN 'deals_won' THEN coalesce(d.deals_won, 0)
        WHEN 'new_customers' THEN coalesce(cu.new_customers, 0)
        WHEN 'task_completion_rate' THEN coalesce(ta.task_rate, 0)
        ELSE 0
      END AS metric_value,
      (
        SELECT t.target_value FROM public.agent_targets t
        WHERE t.dealership_id = p_dealership_id
          AND t.period_start = p_period_start AND t.period_end = p_period_end
          AND t.metric = p_metric
          AND (t.agent_id = a.agent_id OR t.agent_id IS NULL)
        ORDER BY t.agent_id NULLS LAST LIMIT 1
      ) AS target_value
    FROM agents a
    LEFT JOIN sales_agg sa ON sa.agent_id = a.agent_id
    LEFT JOIN td_agg td ON td.agent_id = a.agent_id
    LEFT JOIN deals_agg d ON d.agent_id = a.agent_id
    LEFT JOIN customers_agg cu ON cu.agent_id = a.agent_id
    LEFT JOIN tasks_agg ta ON ta.agent_id = a.agent_id
  ),
  ranked AS (
    SELECT *, row_number() OVER (ORDER BY metric_value DESC) AS rank
    FROM agent_metrics
  )
  SELECT json_agg(
    json_build_object(
      'agent_id', r.agent_id,
      'full_name', CASE
        WHEN v_leaderboard_visible OR r.is_current THEN r.full_name
        ELSE 'Agent #' || r.rank
      END,
      'avatar_url', CASE
        WHEN v_leaderboard_visible OR r.is_current THEN r.avatar_url
        ELSE NULL
      END,
      'metric_value', r.metric_value,
      'target_value', r.target_value,
      'rank', r.rank,
      'is_current', r.is_current
    ) ORDER BY r.rank
  ) INTO v_result
  FROM ranked r
  WHERE v_leaderboard_visible OR r.is_current;

  RETURN coalesce(v_result, '[]'::json);
END;
$$;

-- ============ 4. Leaderboard #1 achievement — batch job ============

CREATE OR REPLACE FUNCTION award_leaderboard_achievement()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership record;
  v_period_start date;
  v_period_end date;
  v_period_start_ts timestamptz;
  v_period_end_ts timestamptz;
  v_is_boundary boolean;
  v_winner record;
BEGIN
  -- Run for each dealership
  FOR v_dealership IN
    SELECT id, gamification_period FROM public.dealerships
  LOOP
    -- Check if today is a period boundary (first day of new period)
    v_is_boundary := CASE v_dealership.gamification_period
      WHEN 'weekly' THEN extract(isodow FROM current_date) = 1  -- Monday
      WHEN 'monthly' THEN extract(day FROM current_date) = 1
      WHEN 'quarterly' THEN extract(day FROM current_date) = 1
        AND extract(month FROM current_date) IN (1, 4, 7, 10)
      WHEN 'yearly' THEN extract(doy FROM current_date) = 1
      ELSE false
    END;

    -- Skip if today is not a boundary day for this dealership's period
    IF NOT v_is_boundary THEN
      CONTINUE;
    END IF;

    -- Calculate PREVIOUS period bounds (the one that just ended)
    v_period_end := CASE v_dealership.gamification_period
      WHEN 'weekly' THEN date_trunc('week', current_date)::date
      WHEN 'monthly' THEN date_trunc('month', current_date)::date
      WHEN 'quarterly' THEN date_trunc('quarter', current_date)::date
      WHEN 'yearly' THEN date_trunc('year', current_date)::date
      ELSE date_trunc('month', current_date)::date
    END;

    v_period_start := CASE v_dealership.gamification_period
      WHEN 'weekly' THEN (v_period_end - interval '7 days')::date
      WHEN 'monthly' THEN (v_period_end - interval '1 month')::date
      WHEN 'quarterly' THEN (v_period_end - interval '3 months')::date
      WHEN 'yearly' THEN (v_period_end - interval '1 year')::date
      ELSE (v_period_end - interval '1 month')::date
    END;

    v_period_start_ts := v_period_start::date AT TIME ZONE 'Europe/Bucharest';
    v_period_end_ts := v_period_end::date AT TIME ZONE 'Europe/Bucharest';

    -- Find ALL agents tied for #1 in sales for the previous period
    FOR v_winner IN
      WITH ranked AS (
        SELECT s.agent_id, count(*) AS sale_count,
               rank() OVER (ORDER BY count(*) DESC) AS rnk
        FROM public.sales s
        JOIN public.profiles p ON p.id = s.agent_id
          AND p.dealership_id = v_dealership.id AND p.is_active = true
        JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'agent'
        WHERE s.dealership_id = v_dealership.id
          AND s.status != 'cancelled'
          AND s.created_at >= v_period_start_ts
          AND s.created_at < v_period_end_ts
        GROUP BY s.agent_id
        HAVING count(*) > 0
      )
      SELECT agent_id FROM ranked WHERE rnk = 1
    LOOP
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code, metadata)
      VALUES (
        v_dealership.id,
        v_winner.agent_id,
        'leaderboard_1',
        jsonb_build_object(
          'period', v_dealership.gamification_period,
          'period_start', v_period_start,
          'period_end', v_period_end
        )
      )
      ON CONFLICT (agent_id, achievement_code) DO NOTHING;
    END LOOP;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION award_leaderboard_achievement() FROM PUBLIC;

-- pg_cron job: daily at 00:05 UTC (function has boundary guard — skips non-boundary days)
SELECT cron.schedule(
  'gamification-leaderboard-award',
  '5 0 * * *',
  $$SELECT public.award_leaderboard_achievement()$$
);
