# Agent Objectives & Gamification — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add performance tracking with targets, leaderboards, achievements, and streaks to Primkron CRM.

**Architecture:** Supabase migration creates 3 tables + 5 RPCs. Frontend adds `/performanta` page, dashboard widget, and `/settings/obiective` settings section. KPIs calculated live from existing tables. Hooks use TanStack Query with centralized query keys.

**Tech Stack:** PostgreSQL (Supabase), React, TanStack Query, Lucide icons, Vitest

**Spec:** `docs/superpowers/specs/2026-03-21-gamification-design.md`

---

## File Structure

### New Files (9)
| File | Responsibility |
|------|---------------|
| `supabase/migrations/20260321240000_create_gamification.sql` | Tables, RLS, RPCs |
| `src/hooks/useGamification.ts` | `useAgentPerformance`, `useLeaderboard`, `useGamificationSettings` hooks |
| `src/lib/gamificationPeriod.ts` | Period calculation helpers (start/end dates from period type) |
| `src/lib/achievementDefs.ts` | Achievement definitions (code, name, icon, description) |
| `src/pages/PerformancePage.tsx` | Main `/performanta` page |
| `src/components/performance/TargetCards.tsx` | 6 target progress cards |
| `src/components/performance/LeaderboardTable.tsx` | Ranked leaderboard with metric tabs |
| `src/components/performance/AchievementsGrid.tsx` | Unlocked + locked achievement badges |
| `src/pages/settings/sections/ObjectivesSection.tsx` | Owner settings for targets + gamification config |

### Modified Files (4)
| File | Change |
|------|--------|
| `src/lib/queryKeys.ts` | Add `agentPerformance`, `leaderboard`, `gamificationSettings` keys |
| `src/App.tsx` | Add lazy imports + routes for `/performanta` and `/settings/obiective` |
| `src/components/layout/AppSidebar.tsx` | Add "Performanță" menu item |
| `src/pages/settings/SettingsSidebar.tsx` | Add "Obiective" nav item under COMPANIE |

### Optional: Dashboard Widget (1)
| File | Responsibility |
|------|---------------|
| `src/components/dashboard/PerformanceWidget.tsx` | Compact card for dashboard |

---

## Task 1: Migration — Tables, RLS, and RPCs

**Files:**
- Create: `supabase/migrations/20260321240000_create_gamification.sql`

- [ ] **Step 1: Write the migration file**

```sql
-- Gamification: agent targets, achievements, streaks + RPCs

-- ============ TABLES ============

-- Agent targets (global + per-agent)
CREATE TABLE IF NOT EXISTS agent_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES profiles(id) ON DELETE CASCADE,
  metric text NOT NULL CHECK (metric IN (
    'sales_count', 'revenue', 'test_drives_completed',
    'deals_won', 'new_customers', 'task_completion_rate'
  )),
  target_value numeric NOT NULL CHECK (target_value > 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_period CHECK (period_end > period_start)
);

CREATE UNIQUE INDEX idx_agent_targets_unique
  ON agent_targets (dealership_id, COALESCE(agent_id, '00000000-0000-0000-0000-000000000000'), metric, period_start);

CREATE INDEX idx_agent_targets_dealership ON agent_targets(dealership_id);
CREATE INDEX idx_agent_targets_agent ON agent_targets(agent_id) WHERE agent_id IS NOT NULL;

-- Agent achievements (permanent, never removed)
CREATE TABLE IF NOT EXISTS agent_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_code text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb DEFAULT '{}',
  CONSTRAINT unique_achievement UNIQUE (agent_id, achievement_code)
);

CREATE INDEX idx_agent_achievements_agent ON agent_achievements(agent_id);

-- Agent streaks (one row per agent)
CREATE TABLE IF NOT EXISTS agent_streaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  current_streak int NOT NULL DEFAULT 0,
  longest_streak int NOT NULL DEFAULT 0,
  last_activity_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Gamification settings on dealerships
ALTER TABLE dealerships ADD COLUMN IF NOT EXISTS gamification_period text NOT NULL DEFAULT 'monthly'
  CHECK (gamification_period IN ('weekly', 'monthly', 'quarterly', 'yearly'));
ALTER TABLE dealerships ADD COLUMN IF NOT EXISTS leaderboard_visible boolean NOT NULL DEFAULT true;

-- ============ RLS ============

ALTER TABLE agent_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_streaks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dealership targets"
  ON agent_targets FOR SELECT
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Users can view own dealership achievements"
  ON agent_achievements FOR SELECT
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

CREATE POLICY "Users can view own dealership streaks"
  ON agent_streaks FOR SELECT
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));

-- ============ RPC: get_agent_performance ============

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

  -- Convert dates to timestamptz (Europe/Bucharest default)
  v_period_start_ts := p_period_start::timestamptz;
  v_period_end_ts := (p_period_end + 1)::timestamptz;

  -- Sales count & revenue
  SELECT
    count(*),
    coalesce(sum(sale_price), 0)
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
  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'completed')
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
  WHERE agent_id = p_agent_id;

  IF NOT FOUND THEN
    v_streak_current := 0;
    v_streak_longest := 0;
  END IF;

  -- Achievement count
  SELECT count(*) INTO v_achievement_count
  FROM public.agent_achievements
  WHERE agent_id = p_agent_id;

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
        ORDER BY t.metric, t.agent_id NULLS LAST -- specific agent target wins over global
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

-- ============ RPC: get_leaderboard ============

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

  -- Verify caller belongs to dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT leaderboard_visible INTO v_leaderboard_visible
  FROM public.dealerships WHERE id = p_dealership_id;

  v_period_start_ts := p_period_start::timestamptz;
  v_period_end_ts := (p_period_end + 1)::timestamptz;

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

-- ============ RPC: check_and_update_streak ============

CREATE OR REPLACE FUNCTION check_and_update_streak(p_agent_id uuid)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_dealership_id uuid;
  v_today date := current_date;
  v_last_date date;
  v_current int;
  v_longest int;
  v_new_achievements json := '[]'::json;
BEGIN
  -- Get dealership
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

  -- Check streak achievements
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

  -- Check all 12 achievements (ON CONFLICT DO NOTHING prevents duplicates)

  -- first_sale: 1 sale ever
  IF (SELECT count(*) FROM public.sales WHERE agent_id = p_agent_id AND status != 'cancelled') >= 1 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'first_sale')
    ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- sales_50_total: 50 cumulative sales
  IF (SELECT count(*) FROM public.sales WHERE agent_id = p_agent_id AND status != 'cancelled') >= 50 THEN
    INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
    VALUES (v_dealership_id, p_agent_id, 'sales_50_total')
    ON CONFLICT (agent_id, achievement_code) DO NOTHING;
  END IF;

  -- Period-aware achievements (use dealership's gamification_period)
  DECLARE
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
    SELECT gamification_period INTO v_period FROM public.dealerships WHERE id = v_dealership_id;
    -- Calculate current period bounds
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
      VALUES (v_dealership_id, p_agent_id, 'sales_10_month') ON CONFLICT DO NOTHING;
    END IF;

    -- revenue_100k
    SELECT coalesce(sum(sale_price), 0) INTO v_period_revenue FROM public.sales
    WHERE agent_id = p_agent_id AND dealership_id = v_dealership_id
      AND status != 'cancelled' AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz;
    IF v_period_revenue >= 100000 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'revenue_100k') ON CONFLICT DO NOTHING;
    END IF;

    -- td_10
    SELECT count(*) INTO v_period_tds FROM public.test_drives
    WHERE assigned_agent_id = p_agent_id AND dealership_id = v_dealership_id
      AND status = 'completed' AND test_drive_date >= v_ps::timestamptz AND test_drive_date < v_pe::timestamptz;
    IF v_period_tds >= 10 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'td_10') ON CONFLICT DO NOTHING;
    END IF;

    -- conversion_80 (min 5 deals)
    SELECT count(*), count(*) FILTER (WHERE stage = 'castigat')
    INTO v_period_deals_total, v_period_deals_won
    FROM public.sales_pipeline
    WHERE assigned_to = p_agent_id AND dealership_id = v_dealership_id
      AND closed_date >= v_ps AND closed_date < v_pe;
    IF v_period_deals_total >= 5 AND (v_period_deals_won::numeric / v_period_deals_total) >= 0.8 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'conversion_80') ON CONFLICT DO NOTHING;
    END IF;

    -- tasks_100_ontime (min 10)
    SELECT count(*), count(*) FILTER (WHERE status = 'completed'),
           count(*) FILTER (WHERE status = 'completed' AND (due_date IS NULL OR completed_at <= due_date::timestamptz))
    INTO v_period_tasks_total, v_period_tasks_completed, v_period_tasks_ontime
    FROM public.tasks
    WHERE assigned_to = p_agent_id AND dealership_id = v_dealership_id
      AND created_at >= v_ps::timestamptz AND created_at < v_pe::timestamptz;
    IF v_period_tasks_total >= 10 AND v_period_tasks_completed = v_period_tasks_total
       AND v_period_tasks_ontime = v_period_tasks_completed THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'tasks_100_ontime') ON CONFLICT DO NOTHING;
    END IF;

    -- target_hit (any metric >= 100% of target)
    IF EXISTS (
      SELECT 1 FROM public.agent_targets t
      WHERE t.dealership_id = v_dealership_id
        AND t.period_start = v_ps AND t.period_end = v_pe
        AND (t.agent_id = p_agent_id OR t.agent_id IS NULL)
    ) THEN
      -- Check if any actual metric >= its target (simplified: check sales)
      IF v_period_sales >= coalesce((
        SELECT t.target_value FROM public.agent_targets t
        WHERE t.dealership_id = v_dealership_id AND t.metric = 'sales_count'
          AND t.period_start = v_ps AND (t.agent_id = p_agent_id OR t.agent_id IS NULL)
        ORDER BY t.agent_id NULLS LAST LIMIT 1
      ), 999999) THEN
        INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
        VALUES (v_dealership_id, p_agent_id, 'target_hit') ON CONFLICT DO NOTHING;
      END IF;
    END IF;

    -- td_to_sale: 5 TDs where customer bought the same car (all-time)
    IF (SELECT count(*) FROM public.test_drives td
        JOIN public.sales s ON s.customer_id = td.customer_id AND s.car_id = td.car_id
        WHERE td.assigned_agent_id = p_agent_id AND td.status = 'completed'
          AND s.status != 'cancelled') >= 5 THEN
      INSERT INTO public.agent_achievements (dealership_id, agent_id, achievement_code)
      VALUES (v_dealership_id, p_agent_id, 'td_to_sale') ON CONFLICT DO NOTHING;
    END IF;

    -- leaderboard_1: deferred to period-end batch job (V1.1)
    -- This requires comparing all agents, not suitable for per-activity check
  END;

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

-- ============ RPC: upsert_agent_targets ============

CREATE OR REPLACE FUNCTION upsert_agent_targets(p_dealership_id uuid, p_targets jsonb)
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
    RAISE EXCEPTION 'Only owners can set targets';
  END IF;

  FOR v_target IN SELECT * FROM jsonb_array_elements(p_targets)
  LOOP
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

-- ============ RPC: update_gamification_settings ============

CREATE OR REPLACE FUNCTION update_gamification_settings(
  p_dealership_id uuid,
  p_period text,
  p_leaderboard_visible boolean
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Verify caller is owner
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = 'owner'
      AND p.dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Only owners can update settings';
  END IF;

  UPDATE public.dealerships
  SET gamification_period = p_period,
      leaderboard_visible = p_leaderboard_visible
  WHERE id = p_dealership_id;
END;
$$;

-- ============ PERMISSIONS ============

REVOKE EXECUTE ON FUNCTION get_agent_performance(uuid, uuid, date, date) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_leaderboard(uuid, text, date, date) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION check_and_update_streak(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION upsert_agent_targets(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION update_gamification_settings(uuid, text, boolean) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION get_agent_performance(uuid, uuid, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION get_leaderboard(uuid, text, date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION check_and_update_streak(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION upsert_agent_targets(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION update_gamification_settings(uuid, text, boolean) TO authenticated;

-- ============ TRIGGERS: auto-call check_and_update_streak ============

CREATE OR REPLACE FUNCTION fn_gamification_streak_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_agent_id uuid;
BEGIN
  -- Determine agent_id based on source table
  v_agent_id := CASE TG_TABLE_NAME
    WHEN 'sales' THEN NEW.agent_id
    WHEN 'sales_pipeline' THEN NEW.assigned_to
    WHEN 'test_drives' THEN NEW.assigned_agent_id
    WHEN 'tasks' THEN NEW.assigned_to
  END;

  IF v_agent_id IS NOT NULL THEN
    PERFORM public.check_and_update_streak(v_agent_id);
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger on sale creation
CREATE TRIGGER trg_gamification_sale
  AFTER INSERT ON sales
  FOR EACH ROW
  WHEN (NEW.status != 'cancelled')
  EXECUTE FUNCTION fn_gamification_streak_trigger();

-- Trigger on deal won
CREATE TRIGGER trg_gamification_deal_won
  AFTER UPDATE ON sales_pipeline
  FOR EACH ROW
  WHEN (NEW.stage = 'castigat' AND OLD.stage IS DISTINCT FROM 'castigat')
  EXECUTE FUNCTION fn_gamification_streak_trigger();

-- Trigger on test drive completed
CREATE TRIGGER trg_gamification_td_completed
  AFTER UPDATE ON test_drives
  FOR EACH ROW
  WHEN (NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed')
  EXECUTE FUNCTION fn_gamification_streak_trigger();

-- Trigger on task completed
CREATE TRIGGER trg_gamification_task_completed
  AFTER UPDATE ON tasks
  FOR EACH ROW
  WHEN (NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed')
  EXECUTE FUNCTION fn_gamification_streak_trigger();
```

- [ ] **Step 2: Apply migration to Supabase**

Run: `npx supabase db push --include-all`
Expected: Migration applied successfully

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260321240000_create_gamification.sql
git commit -m "feat: gamification migration — tables, RLS, RPCs for targets/achievements/streaks"
```

---

## Task 2: Period Helpers + Achievement Definitions + Query Keys

**Files:**
- Create: `src/lib/gamificationPeriod.ts`
- Create: `src/lib/achievementDefs.ts`
- Modify: `src/lib/queryKeys.ts`

- [ ] **Step 1: Create period helper utilities**

Create `src/lib/gamificationPeriod.ts`:

```typescript
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, startOfYear, endOfYear } from 'date-fns';

export type GamificationPeriod = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export const PERIOD_LABELS: Record<GamificationPeriod, string> = {
  weekly: 'Săptămânal',
  monthly: 'Lunar',
  quarterly: 'Trimestrial',
  yearly: 'Anual',
};

export function getPeriodBounds(
  period: GamificationPeriod,
  referenceDate: Date = new Date()
): { start: string; end: string; label: string } {
  let start: Date;
  let end: Date;
  let label: string;

  switch (period) {
    case 'weekly':
      start = startOfWeek(referenceDate, { weekStartsOn: 1 });
      end = endOfWeek(referenceDate, { weekStartsOn: 1 });
      label = `Săpt. ${start.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })} - ${end.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' })}`;
      break;
    case 'monthly':
      start = startOfMonth(referenceDate);
      end = endOfMonth(referenceDate);
      label = referenceDate.toLocaleDateString('ro-RO', { month: 'long', year: 'numeric' });
      break;
    case 'quarterly':
      start = startOfQuarter(referenceDate);
      end = endOfQuarter(referenceDate);
      label = `T${Math.ceil((referenceDate.getMonth() + 1) / 3)} ${referenceDate.getFullYear()}`;
      break;
    case 'yearly':
      start = startOfYear(referenceDate);
      end = endOfYear(referenceDate);
      label = `${referenceDate.getFullYear()}`;
      break;
  }

  return {
    start: start.toISOString().split('T')[0],
    end: end.toISOString().split('T')[0],
    label,
  };
}
```

- [ ] **Step 2: Create achievement definitions**

Create `src/lib/achievementDefs.ts`:

```typescript
import {
  Car, CheckCircle, Crown, Crosshair, Flame, Gem,
  Medal, Star, Target, TrendingUp, Trophy, Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface AchievementDef {
  code: string;
  name: string;
  description: string;
  icon: LucideIcon;
  category: 'sales' | 'pipeline' | 'test_drives' | 'tasks' | 'streaks';
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // Sales
  { code: 'first_sale', name: 'Prima vânzare', description: '1 vânzare realizată', icon: Star, category: 'sales' },
  { code: 'sales_10_month', name: '10 vânzări / perioadă', description: '10 vânzări într-o perioadă', icon: Trophy, category: 'sales' },
  { code: 'sales_50_total', name: '50 vânzări total', description: '50 vânzări cumulate', icon: Medal, category: 'sales' },
  { code: 'revenue_100k', name: '100k venit / perioadă', description: 'Venit ≥ 100.000 într-o perioadă', icon: Gem, category: 'sales' },
  // Pipeline
  { code: 'conversion_80', name: 'Conversie 80%+', description: 'Rată conversie ≥ 80% (min 5 deals)', icon: TrendingUp, category: 'pipeline' },
  { code: 'leaderboard_1', name: '#1 pe clasament', description: 'Primul loc pe orice metrică', icon: Crown, category: 'pipeline' },
  // Test Drives
  { code: 'td_10', name: '10 test drive-uri', description: '10 test drive-uri completate', icon: Car, category: 'test_drives' },
  { code: 'td_to_sale', name: 'TD convertit în vânzare', description: '5 test drive-uri convertite', icon: Target, category: 'test_drives' },
  // Tasks
  { code: 'tasks_100_ontime', name: '100% tasks la timp', description: 'Toate task-urile la timp (min 10)', icon: CheckCircle, category: 'tasks' },
  { code: 'target_hit', name: 'Target atins', description: 'Orice metrică ≥ 100% din target', icon: Crosshair, category: 'tasks' },
  // Streaks
  { code: 'streak_7', name: 'Streak 7 zile', description: '7 zile consecutive cu activitate', icon: Flame, category: 'streaks' },
  { code: 'streak_30', name: 'Streak 30 zile', description: '30 zile consecutive cu activitate', icon: Zap, category: 'streaks' },
];

export const ACHIEVEMENT_MAP = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.code, a])
) as Record<string, AchievementDef>;
```

- [ ] **Step 3: Add query keys**

In `src/lib/queryKeys.ts`, add before the closing `} as const;`:

```typescript
  // Gamification
  agentPerformance: (dealershipId?: string, agentId?: string, periodStart?: string) =>
    ['agent-performance', dealershipId, agentId, periodStart] as const,
  leaderboard: (dealershipId?: string, metric?: string, periodStart?: string) =>
    ['leaderboard', dealershipId, metric, periodStart] as const,
  gamificationSettings: (dealershipId?: string) => ['gamification-settings', dealershipId] as const,
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add src/lib/gamificationPeriod.ts src/lib/achievementDefs.ts src/lib/queryKeys.ts
git commit -m "feat: gamification helpers — period utils, achievement definitions, query keys"
```

---

## Task 3: Hooks — useGamification

**Files:**
- Create: `src/hooks/useGamification.ts`

- [ ] **Step 1: Create gamification hooks**

Create `src/hooks/useGamification.ts`:

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { useAuth } from '@/hooks/useAuth';

export interface PerformanceMetrics {
  sales_count: number;
  revenue: number;
  test_drives_completed: number;
  deals_won: number;
  new_customers: number;
  task_completion_rate: number;
}

export interface PerformanceData {
  metrics: PerformanceMetrics;
  targets: Record<string, number> | null;
  streak: { current: number; longest: number };
  achievement_count: number;
}

export interface LeaderboardEntry {
  agent_id: string;
  full_name: string;
  avatar_url: string | null;
  metric_value: number;
  target_value: number | null;
  rank: number;
  is_current: boolean;
}

export function useAgentPerformance(agentId?: string, periodStart?: string, periodEnd?: string) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.agentPerformance(dealershipId, agentId, periodStart),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_agent_performance' as string, {
        p_dealership_id: dealershipId,
        p_agent_id: agentId,
        p_period_start: periodStart,
        p_period_end: periodEnd,
      });
      if (error) throw error;
      return data as unknown as PerformanceData;
    },
    enabled: !!dealershipId && !!agentId && !!periodStart && !!periodEnd,
    staleTime: 30_000,
  });
}

export function useLeaderboard(metric?: string, periodStart?: string, periodEnd?: string) {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.leaderboard(dealershipId, metric, periodStart),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_leaderboard' as string, {
        p_dealership_id: dealershipId,
        p_metric: metric,
        p_period_start: periodStart,
        p_period_end: periodEnd,
      });
      if (error) throw error;
      return (data as unknown as LeaderboardEntry[]) || [];
    },
    enabled: !!dealershipId && !!metric && !!periodStart && !!periodEnd,
    staleTime: 30_000,
  });
}

export function useGamificationSettings() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  return useQuery({
    queryKey: queryKeys.gamificationSettings(dealershipId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('dealerships')
        .select('gamification_period, leaderboard_visible')
        .eq('id', dealershipId!)
        .single();
      if (error) throw error;
      return data as { gamification_period: string; leaderboard_visible: boolean };
    },
    enabled: !!dealershipId,
  });
}

export function useUpsertTargets() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (targets: Array<{
      agent_id: string | null;
      metric: string;
      target_value: number;
      period_start: string;
      period_end: string;
    }>) => {
      const { error } = await supabase.rpc('upsert_agent_targets' as string, {
        p_dealership_id: profile?.dealership_id,
        p_targets: targets,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-performance'] });
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });
}

export function useUpdateGamificationSettings() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { period: string; leaderboard_visible: boolean }) => {
      const { error } = await supabase.rpc('update_gamification_settings' as string, {
        p_dealership_id: profile?.dealership_id,
        p_period: params.period,
        p_leaderboard_visible: params.leaderboard_visible,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['gamification-settings'] });
    },
  });
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useGamification.ts
git commit -m "feat: gamification hooks — performance, leaderboard, settings, mutations"
```

---

## Task 4: Settings Section — `/settings/obiective`

**Files:**
- Create: `src/pages/settings/sections/ObjectivesSection.tsx`
- Modify: `src/pages/settings/SettingsSidebar.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Create ObjectivesSection component**

Create `src/pages/settings/sections/ObjectivesSection.tsx`. This is the owner-only page for setting targets, period, and leaderboard visibility. Contains:
- Period selector dropdown
- Leaderboard visibility toggle
- 6 global target input fields
- Per-agent override list with "Personalizează" button
- Save/cancel buttons

Uses `useGamificationSettings()`, `useUpsertTargets()`, `useUpdateGamificationSettings()` from `src/hooks/useGamification.ts`. Uses `getPeriodBounds()` from `src/lib/gamificationPeriod.ts` to calculate current period dates. Uses `useTeamMembers()` from existing hooks for agent list.

UI pattern: follow existing settings sections (see `SecuritySection.tsx` for Card pattern with CardHeader/CardContent). All text in Romanian. Use `rounded-md` borders per design system.

- [ ] **Step 2: Add sidebar nav item**

In `src/pages/settings/SettingsSidebar.tsx`, add to the COMPANIE group (after the last item like "Securitate Org."):

```typescript
{ label: 'Obiective', path: '/settings/obiective', icon: Target, ownerOnly: true },
```

Import `Target` from `lucide-react`.

- [ ] **Step 3: Add route in App.tsx**

Add lazy import:
```typescript
const ObjectivesSection = lazy(() => import('./pages/settings/sections/ObjectivesSection'));
```

Add route under settings:
```tsx
<Route path="obiective" element={<ObjectivesSection />} />
```

- [ ] **Step 4: Verify TypeScript compiles and test in browser**

Run: `npx tsc --noEmit`
Navigate to: `http://localhost:8080/settings/obiective`
Expected: Settings page renders with period selector, toggle, and target inputs

- [ ] **Step 5: Commit**

```bash
git add src/pages/settings/sections/ObjectivesSection.tsx src/pages/settings/SettingsSidebar.tsx src/App.tsx
git commit -m "feat: /settings/obiective — owner targets and gamification settings"
```

---

## Task 5: Performance Page — Target Cards

**Files:**
- Create: `src/components/performance/TargetCards.tsx`

- [ ] **Step 1: Create TargetCards component**

6 cards in a 3x2 grid. Each card shows:
- Metric label (Romanian)
- Current value / target value
- Progress bar (color-coded per metric)
- Percentage text
- "Target atins ✓" when ≥ 100%

Props: `metrics: PerformanceMetrics`, `targets: Record<string, number> | null`

Metric labels and colors:
```typescript
const METRIC_CONFIG = {
  sales_count: { label: 'Vânzări', color: 'bg-blue-500' },
  revenue: { label: 'Venit', color: 'bg-amber-500' },
  test_drives_completed: { label: 'Test Drive-uri', color: 'bg-emerald-500' },
  deals_won: { label: 'Deal-uri câștigate', color: 'bg-violet-500' },
  new_customers: { label: 'Clienți noi', color: 'bg-pink-500' },
  task_completion_rate: { label: 'Task-uri completate', color: 'bg-teal-500', suffix: '%' },
};
```

Uses Card components from `@/components/ui/card` and Progress from `@/components/ui/progress`.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/performance/TargetCards.tsx
git commit -m "feat: TargetCards component — 6 metric progress cards"
```

---

## Task 6: Performance Page — Leaderboard Table

**Files:**
- Create: `src/components/performance/LeaderboardTable.tsx`

- [ ] **Step 1: Create LeaderboardTable component**

Features:
- Metric tabs at top (Vânzări | Venit | Deal-uri | Test Drives | Clienți | Tasks)
- Ranked table with columns: #, avatar, name, metric value, target %, rank medals (1st/2nd/3rd)
- Current user highlighted with border
- Handles empty state and loading

Props: `periodStart: string`, `periodEnd: string`

Uses `useLeaderboard()` hook. Each tab changes the `metric` parameter. Uses Lucide icons for medals (`Crown`, `Medal`). Avatar fallback with initials.

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/performance/LeaderboardTable.tsx
git commit -m "feat: LeaderboardTable component — ranked agents with metric tabs"
```

---

## Task 7: Performance Page — Achievements Grid

**Files:**
- Create: `src/components/performance/AchievementsGrid.tsx`

- [ ] **Step 1: Create AchievementsGrid component**

Features:
- 3-column grid of achievement cards
- Unlocked: solid border (emerald), icon colored, date shown
- Locked: dashed border, semi-transparent, progress shown (e.g., "3/10")
- Uses `ACHIEVEMENTS` from `src/lib/achievementDefs.ts`
- Header: "Achievement-uri — X din 12 deblocate"

Props: `unlockedCodes: string[]`, `metrics: PerformanceMetrics` (for progress calculation)

Query unlocked achievements from `agent_achievements` table via supabase.from().

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/performance/AchievementsGrid.tsx
git commit -m "feat: AchievementsGrid component — unlocked + locked achievements"
```

---

## Task 8: Performance Page — Main Page Assembly

**Files:**
- Create: `src/pages/PerformancePage.tsx`
- Modify: `src/App.tsx`
- Modify: `src/components/layout/AppSidebar.tsx`

- [ ] **Step 1: Create PerformancePage**

Create `src/pages/PerformancePage.tsx`. Assembles all components:
- Header: "Performanța mea" (agent) or "Performanță echipă" (owner) + period label + streak badge
- Agent dropdown (owner only) using `useTeamMembers()`
- `TargetCards` with data from `useAgentPerformance()`
- `LeaderboardTable`
- `AchievementsGrid`
- Loading/error states

Uses `useGamificationSettings()` to get period type, then `getPeriodBounds()` for dates.

- [ ] **Step 2: Add route in App.tsx**

Add lazy import:
```typescript
const PerformancePage = lazy(() => import('./pages/PerformancePage'));
```

Add route (inside ProtectedRoute, same level as other main pages):
```tsx
<Route path="/performanta" element={<PerformancePage />} />
```

- [ ] **Step 3: Add sidebar menu item**

In `src/components/layout/AppSidebar.tsx`, add "Performanță" item with `BarChart3` icon from lucide-react. Place between Reports and Settings items.

```typescript
{ title: 'Performanță', url: '/performanta', icon: BarChart3 },
```

- [ ] **Step 4: Verify TypeScript compiles and test in browser**

Run: `npx tsc --noEmit`
Navigate to: `http://localhost:8080/performanta`
Expected: Performance page renders with target cards, leaderboard, achievements

- [ ] **Step 5: Commit**

```bash
git add src/pages/PerformancePage.tsx src/App.tsx src/components/layout/AppSidebar.tsx
git commit -m "feat: /performanta page — targets, leaderboard, achievements, streaks"
```

---

## Task 9: Dashboard Widget

**Files:**
- Create: `src/components/dashboard/PerformanceWidget.tsx`
- Modify: `src/pages/Dashboard.tsx`

- [ ] **Step 1: Create PerformanceWidget**

Compact card for dashboard. Shows:
- Title: "Performanța mea" (agent) / "Performanță echipă" (owner)
- Streak badge (Flame icon + count)
- Top 3 metrics (sales, revenue, deals) with mini progress bars
- Leaderboard position text
- "Vezi detalii →" link to `/performanta`

Uses `useAgentPerformance()` and `useGamificationSettings()`. Handles "no targets set" gracefully.

- [ ] **Step 2: Add widget to Dashboard**

In `src/pages/Dashboard.tsx`, import and render `PerformanceWidget` alongside existing cards.

- [ ] **Step 3: Verify in browser**

Navigate to: `http://localhost:8080/dashboard`
Expected: Performance widget card visible on dashboard

- [ ] **Step 4: Commit**

```bash
git add src/components/dashboard/PerformanceWidget.tsx src/pages/Dashboard.tsx
git commit -m "feat: dashboard performance widget — targets, streak, leaderboard position"
```

---

## Task 10: Review & Final Polish

- [ ] **Step 1: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 2: Run review-all on all new files**

```bash
/review-all "check security, edge cases, performance"
```

Files to review:
- `supabase/migrations/20260321240000_create_gamification.sql`
- `src/hooks/useGamification.ts`
- `src/pages/PerformancePage.tsx`
- `src/pages/settings/sections/ObjectivesSection.tsx`
- `src/components/performance/TargetCards.tsx`
- `src/components/performance/LeaderboardTable.tsx`
- `src/components/performance/AchievementsGrid.tsx`

- [ ] **Step 3: Fix any review findings**

- [ ] **Step 4: Test in browser**

Test checklist:
- `/settings/obiective` — set period, toggle leaderboard, save global targets
- `/performanta` — see target cards, leaderboard, achievements
- Dashboard — performance widget visible
- Console — no errors

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "fix: address review findings for gamification feature"
```
