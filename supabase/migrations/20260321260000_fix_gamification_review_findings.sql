-- Fix gamification RPCs based on quad review findings
-- Fixes: cross-tenant validation, timezone, achievement guards, target_hit all metrics,
--        td_to_sale dealership scope, revoke check_and_update_streak from authenticated

-- ============ Fix get_agent_performance: validate agent belongs to dealership + timezone ============

CREATE OR REPLACE FUNCTION get_agent_performance(
  p_dealership_id uuid,
  p_agent_id uuid,
  p_period_start date,
  p_period_end date
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result json;
  v_sales_count int;
  v_revenue numeric;
  v_td_completed int;
  v_deals_won int;
  v_new_customers int;
  v_task_total int;
  v_task_completed int;
  v_task_rate numeric;
  v_streak_current int;
  v_streak_longest int;
  v_achievement_count int;
  v_period_start_ts timestamptz;
  v_period_end_ts timestamptz;
BEGIN
  -- Verify caller belongs to dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- Verify target agent belongs to same dealership (cross-tenant protection)
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_agent_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Agent not found in dealership';
  END IF;

  -- Convert dates to timestamptz with explicit timezone
  v_period_start_ts := p_period_start::date AT TIME ZONE 'Europe/Bucharest';
  v_period_end_ts := (p_period_end + 1)::date AT TIME ZONE 'Europe/Bucharest';

  -- Sales count & revenue
  SELECT count(*), coalesce(sum(sale_price), 0)
  INTO v_sales_count, v_revenue
  FROM public.sales
  WHERE agent_id = p_agent_id
    AND dealership_id = p_dealership_id
    AND status != 'cancelled'
    AND created_at >= v_period_start_ts
    AND created_at < v_period_end_ts;

  -- Test drives completed
  SELECT count(*) INTO v_td_completed
  FROM public.test_drives
  WHERE assigned_agent_id = p_agent_id
    AND dealership_id = p_dealership_id
    AND status = 'completed'
    AND test_drive_date >= v_period_start_ts
    AND test_drive_date < v_period_end_ts;

  -- Deals won
  SELECT count(*) INTO v_deals_won
  FROM public.sales_pipeline
  WHERE assigned_to = p_agent_id
    AND dealership_id = p_dealership_id
    AND stage = 'castigat'
    AND closed_date >= p_period_start
    AND closed_date <= p_period_end;

  -- New customers
  SELECT count(*) INTO v_new_customers
  FROM public.customers
  WHERE added_by = p_agent_id
    AND dealership_id = p_dealership_id
    AND created_at >= v_period_start_ts
    AND created_at < v_period_end_ts;

  -- Task completion rate
  SELECT count(*), count(*) FILTER (WHERE status = 'completed')
  INTO v_task_total, v_task_completed
  FROM public.tasks
  WHERE assigned_to = p_agent_id
    AND dealership_id = p_dealership_id
    AND created_at >= v_period_start_ts
    AND created_at < v_period_end_ts;

  v_task_rate := CASE WHEN v_task_total > 0
    THEN round((v_task_completed::numeric / v_task_total) * 100, 1)
    ELSE 0 END;

  -- Streak
  SELECT coalesce(current_streak, 0), coalesce(longest_streak, 0)
  INTO v_streak_current, v_streak_longest
  FROM public.agent_streaks
  WHERE agent_id = p_agent_id AND dealership_id = p_dealership_id;

  IF NOT FOUND THEN
    v_streak_current := 0;
    v_streak_longest := 0;
  END IF;

  -- Achievement count
  SELECT count(*) INTO v_achievement_count
  FROM public.agent_achievements
  WHERE agent_id = p_agent_id AND dealership_id = p_dealership_id;

  -- Build result with metrics + targets (specific > global fallback)
  SELECT json_build_object(
    'metrics', json_build_object(
      'sales_count', v_sales_count,
      'revenue', v_revenue,
      'test_drives_completed', v_td_completed,
      'deals_won', v_deals_won,
      'new_customers', v_new_customers,
      'task_completion_rate', v_task_rate
    ),
    'targets', (
      SELECT json_object_agg(m, tv) FROM (
        SELECT DISTINCT ON (t.metric)
          t.metric AS m,
          t.target_value AS tv
        FROM public.agent_targets t
        WHERE t.dealership_id = p_dealership_id
          AND t.period_start = p_period_start
          AND t.period_end = p_period_end
          AND (t.agent_id = p_agent_id OR t.agent_id IS NULL)
        ORDER BY t.metric, t.agent_id NULLS LAST
      ) sub
    ),
    'streak', json_build_object(
      'current', v_streak_current,
      'longest', v_streak_longest
    ),
    'achievement_count', v_achievement_count
  ) INTO v_result;

  RETURN v_result;
END;
$$;

-- ============ Fix get_leaderboard: timezone ============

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

  WITH agent_metrics AS (
    SELECT
      p.id AS agent_id,
      p.full_name,
      p.avatar_url,
      p.id = v_caller_id AS is_current,
      CASE p_metric
        WHEN 'sales_count' THEN (
          SELECT count(*) FROM public.sales s
          WHERE s.agent_id = p.id AND s.dealership_id = p_dealership_id
            AND s.status != 'cancelled'
            AND s.created_at >= v_period_start_ts AND s.created_at < v_period_end_ts
        )
        WHEN 'revenue' THEN (
          SELECT coalesce(sum(s.sale_price), 0) FROM public.sales s
          WHERE s.agent_id = p.id AND s.dealership_id = p_dealership_id
            AND s.status != 'cancelled'
            AND s.created_at >= v_period_start_ts AND s.created_at < v_period_end_ts
        )
        WHEN 'test_drives_completed' THEN (
          SELECT count(*) FROM public.test_drives td
          WHERE td.assigned_agent_id = p.id AND td.dealership_id = p_dealership_id
            AND td.status = 'completed'
            AND td.test_drive_date >= v_period_start_ts AND td.test_drive_date < v_period_end_ts
        )
        WHEN 'deals_won' THEN (
          SELECT count(*) FROM public.sales_pipeline sp
          WHERE sp.assigned_to = p.id AND sp.dealership_id = p_dealership_id
            AND sp.stage = 'castigat'
            AND sp.closed_date >= p_period_start AND sp.closed_date <= p_period_end
        )
        WHEN 'new_customers' THEN (
          SELECT count(*) FROM public.customers c
          WHERE c.added_by = p.id AND c.dealership_id = p_dealership_id
            AND c.created_at >= v_period_start_ts AND c.created_at < v_period_end_ts
        )
        WHEN 'task_completion_rate' THEN (
          SELECT CASE WHEN count(*) > 0
            THEN round((count(*) FILTER (WHERE t.status = 'completed')::numeric / count(*)) * 100, 1)
            ELSE 0 END
          FROM public.tasks t
          WHERE t.assigned_to = p.id AND t.dealership_id = p_dealership_id
            AND t.created_at >= v_period_start_ts AND t.created_at < v_period_end_ts
        )
        ELSE 0
      END AS metric_value,
      (
        SELECT t.target_value FROM public.agent_targets t
        WHERE t.dealership_id = p_dealership_id
          AND t.period_start = p_period_start AND t.period_end = p_period_end
          AND t.metric = p_metric
          AND (t.agent_id = p.id OR t.agent_id IS NULL)
        ORDER BY t.agent_id NULLS LAST LIMIT 1
      ) AS target_value
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'agent'
    WHERE p.dealership_id = p_dealership_id AND p.is_active = true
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

-- ============ Fix check_and_update_streak: achievement guards + target_hit all metrics + td_to_sale scope ============

CREATE OR REPLACE FUNCTION check_and_update_streak(p_agent_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership_id uuid;
  v_today date := current_date;
  v_current int;
  v_longest int;
  v_new_achievements json := '[]'::json;
  v_period text;
  v_ps date;
  v_pe date;
  v_period_sales int;
  v_period_revenue numeric;
  v_period_tds int;
  v_period_deals_total int;
  v_period_deals_won int;
  v_period_tasks_total int;
  v_period_tasks_completed int;
  v_period_tasks_ontime int;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = p_agent_id;

  IF v_dealership_id IS NULL THEN
    RETURN '[]'::json;
  END IF;

  -- Upsert streak
  INSERT INTO public.agent_streaks (dealership_id, agent_id, current_streak, longest_streak, last_activity_date)
  VALUES (v_dealership_id, p_agent_id, 1, 1, v_today)
  ON CONFLICT (agent_id) DO UPDATE SET
    current_streak = CASE
      WHEN agent_streaks.last_activity_date = v_today THEN agent_streaks.current_streak
      WHEN agent_streaks.last_activity_date = v_today - 1 THEN agent_streaks.current_streak + 1
      ELSE 1
    END,
    longest_streak = GREATEST(
      agent_streaks.longest_streak,
      CASE
        WHEN agent_streaks.last_activity_date = v_today THEN agent_streaks.current_streak
        WHEN agent_streaks.last_activity_date = v_today - 1 THEN agent_streaks.current_streak + 1
        ELSE 1
      END
    ),
    last_activity_date = v_today,
    updated_at = now()
  RETURNING current_streak, longest_streak INTO v_current, v_longest;

  -- Streak achievements
  IF v_current >= 7 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code, metadata)
    VALUES (v_dealership_id, p_agent_id, 'streak_7', json_build_object('streak', v_current)::jsonb)
    ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  IF v_current >= 30 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code, metadata)
    VALUES (v_dealership_id, p_agent_id, 'streak_30', json_build_object('streak', v_current)::jsonb)
    ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- Check achievements (skip if already unlocked)

  -- first_sale
  IF NOT EXISTS (SELECT 1 FROM public.agent_achievements WHERE agent_id = p_agent_id AND achievement_code = 'first_sale') THEN
    IF (SELECT count(*) FROM public.sales WHERE agent_id = p_agent_id AND status != 'cancelled') >= 1 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'first_sale') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
    END IF;
  END IF;

  -- sales_50_total
  IF NOT EXISTS (SELECT 1 FROM public.agent_achievements WHERE agent_id = p_agent_id AND achievement_code = 'sales_50_total') THEN
    IF (SELECT count(*) FROM public.sales WHERE agent_id = p_agent_id AND status != 'cancelled') >= 50 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'sales_50_total') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
    END IF;
  END IF;

  -- Period-aware achievements
  SELECT gamification_period INTO v_period FROM public.dealerships WHERE id = v_dealership_id;
  v_ps := CASE v_period
    WHEN 'weekly' THEN date_trunc('week', v_today)::date
    WHEN 'monthly' THEN date_trunc('month', v_today)::date
    WHEN 'quarterly' THEN date_trunc('quarter', v_today)::date
    WHEN 'yearly' THEN date_trunc('year', v_today)::date
    ELSE date_trunc('month', v_today)::date
  END;
  v_pe := CASE v_period
    WHEN 'weekly' THEN (v_ps + interval '7 days')::date
    WHEN 'monthly' THEN (v_ps + interval '1 month')::date
    WHEN 'quarterly' THEN (v_ps + interval '3 months')::date
    WHEN 'yearly' THEN (v_ps + interval '1 year')::date
    ELSE (v_ps + interval '1 month')::date
  END;

  -- sales_10_month
  SELECT count(*) INTO v_period_sales FROM public.sales
  WHERE agent_id = p_agent_id AND dealership_id = v_dealership_id
    AND status != 'cancelled' AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz;
  IF v_period_sales >= 10 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'sales_10_month') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- revenue_100k
  SELECT coalesce(sum(sale_price), 0) INTO v_period_revenue FROM public.sales
  WHERE agent_id = p_agent_id AND dealership_id = v_dealership_id
    AND status != 'cancelled' AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz;
  IF v_period_revenue >= 100000 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'revenue_100k') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- td_10
  SELECT count(*) INTO v_period_tds FROM public.test_drives
  WHERE assigned_agent_id = p_agent_id AND dealership_id = v_dealership_id
    AND status = 'completed' AND test_drive_date >= v_ps::timestamptz AND test_drive_date < v_pe::timestamptz;
  IF v_period_tds >= 10 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'td_10') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- conversion_80 (min 5 deals)
  SELECT count(*), count(*) FILTER (WHERE stage = 'castigat')
  INTO v_period_deals_total, v_period_deals_won
  FROM public.sales_pipeline
  WHERE assigned_to = p_agent_id AND dealership_id = v_dealership_id
    AND closed_date >= v_ps AND closed_date < v_pe;
  IF v_period_deals_total >= 5 AND (v_period_deals_won::numeric / v_period_deals_total) >= 0.8 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'conversion_80') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- tasks_100_ontime (min 10, due_date allows full day)
  SELECT count(*), count(*) FILTER (WHERE status = 'completed'),
         count(*) FILTER (WHERE status = 'completed' AND (due_date IS NULL OR completed_at < (due_date + 1)::date AT TIME ZONE 'Europe/Bucharest'))
  INTO v_period_tasks_total, v_period_tasks_completed, v_period_tasks_ontime
  FROM public.tasks
  WHERE assigned_to = p_agent_id AND dealership_id = v_dealership_id
    AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz;
  IF v_period_tasks_total >= 10 AND v_period_tasks_completed = v_period_tasks_total
     AND v_period_tasks_ontime = v_period_tasks_completed THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'tasks_100_ontime') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- target_hit (any metric >= 100% of target — check all 6 metrics)
  IF NOT EXISTS (SELECT 1 FROM public.agent_achievements WHERE agent_id = p_agent_id AND achievement_code = 'target_hit') THEN
    IF EXISTS (
      SELECT 1 FROM (
        VALUES
          ('sales_count', v_period_sales::numeric),
          ('revenue', v_period_revenue),
          ('test_drives_completed', v_period_tds::numeric),
          ('deals_won', v_period_deals_won::numeric),
          ('new_customers', (SELECT count(*) FROM public.customers
            WHERE added_by = p_agent_id AND dealership_id = v_dealership_id
              AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz)::numeric),
          ('task_completion_rate', CASE WHEN v_period_tasks_total > 0
            THEN round((v_period_tasks_completed::numeric / v_period_tasks_total) * 100, 1) ELSE 0 END)
      ) AS actuals(metric, actual_value)
      JOIN (
        SELECT DISTINCT ON (t.metric) t.metric, t.target_value
        FROM public.agent_targets t
        WHERE t.dealership_id = v_dealership_id
          AND t.period_start = v_ps AND t.period_end = v_pe
          AND (t.agent_id = p_agent_id OR t.agent_id IS NULL)
        ORDER BY t.metric, t.agent_id NULLS LAST
      ) AS targets ON targets.metric = actuals.metric
      WHERE actuals.actual_value >= targets.target_value AND targets.target_value > 0
    ) THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'target_hit') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
    END IF;
  END IF;

  -- td_to_sale: 5 TDs where customer bought the same car (scoped to dealership + agent)
  IF NOT EXISTS (SELECT 1 FROM public.agent_achievements WHERE agent_id = p_agent_id AND achievement_code = 'td_to_sale') THEN
    IF (SELECT count(*) FROM public.test_drives td
        JOIN public.sales s ON s.customer_id = td.customer_id AND s.car_id = td.car_id
          AND s.agent_id = p_agent_id AND s.dealership_id = v_dealership_id
          AND s.status != 'cancelled'
        WHERE td.assigned_agent_id = p_agent_id AND td.dealership_id = v_dealership_id
          AND td.status = 'completed') >= 5 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'td_to_sale') ON CONFLICT (agent_id, achievement_code) DO NOTHING;
    END IF;
  END IF;

  -- Return newly unlocked achievements (those unlocked in last 5 seconds)
  SELECT coalesce(json_agg(
    json_build_object('code', achievement_code, 'unlocked_at', unlocked_at)
  ), '[]'::json) INTO v_new_achievements
  FROM public.agent_achievements
  WHERE agent_id = p_agent_id
    AND unlocked_at >= now() - interval '5 seconds';

  RETURN v_new_achievements;
END;
$$;

-- ============ Fix upsert_agent_targets: validate agent belongs to dealership ============

CREATE OR REPLACE FUNCTION upsert_agent_targets(p_dealership_id uuid, p_targets jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_target jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'owner'
      AND p.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Only owners can set targets';
  END IF;

  FOR v_target IN SELECT * FROM jsonb_array_elements(p_targets)
  LOOP
    -- Verify agent belongs to dealership (cross-tenant protection)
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

-- ============ Revoke check_and_update_streak from authenticated (trigger-only) ============

REVOKE EXECUTE ON FUNCTION check_and_update_streak(uuid) FROM authenticated;
