-- ============================================================================
-- MULTI-AGENT TASK ASSIGNMENT
-- Adds task_assignees junction table + RPCs for multi-agent workflow.
-- assigned_to kept nullable for backward compatibility.
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. JUNCTION TABLE: task_assignees
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.task_assignees (
  task_id    UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT task_assignees_pkey PRIMARY KEY (task_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_task_assignees_user_id ON public.task_assignees(user_id);

-- ============================================================================
-- 2. BACKFILL from existing assigned_to data
-- ============================================================================

INSERT INTO public.task_assignees (task_id, user_id, created_at)
SELECT id, assigned_to, created_at
FROM public.tasks
WHERE assigned_to IS NOT NULL
ON CONFLICT (task_id, user_id) DO NOTHING;

-- ============================================================================
-- 3. RLS on task_assignees
-- ============================================================================

ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;

-- SELECT: users see assignees for tasks in their dealership + is_active gate
DROP POLICY IF EXISTS "Users see task assignees in their dealership" ON public.task_assignees;
CREATE POLICY "Users see task assignees in their dealership"
  ON public.task_assignees FOR SELECT
  USING (
    (
      task_id IN (
        SELECT t.id FROM public.tasks t
        WHERE t.dealership_id IN (
          SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
        )
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- INSERT: task creator or owner can add assignees (must be same dealership)
DROP POLICY IF EXISTS "Creators and owners can add task assignees" ON public.task_assignees;
CREATE POLICY "Creators and owners can add task assignees"
  ON public.task_assignees FOR INSERT
  WITH CHECK (
    (
      task_id IN (
        SELECT t.id FROM public.tasks t
        WHERE t.dealership_id IN (
          SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
        )
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
        AND (
          t.created_by = auth.uid()
          OR is_dealership_owner(auth.uid())
        )
      )
      -- Assignee must also belong to same dealership
      AND user_id IN (
        SELECT p2.id FROM public.profiles p2
        WHERE p2.dealership_id IN (
          SELECT p3.dealership_id FROM public.profiles p3 WHERE p3.id = auth.uid()
        )
      )
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger / SECURITY DEFINER context
  );

-- DELETE: task creator or owner can remove assignees
DROP POLICY IF EXISTS "Creators and owners can remove task assignees" ON public.task_assignees;
CREATE POLICY "Creators and owners can remove task assignees"
  ON public.task_assignees FOR DELETE
  USING (
    (
      task_id IN (
        SELECT t.id FROM public.tasks t
        WHERE t.dealership_id IN (
          SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
        )
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
        AND (
          t.created_by = auth.uid()
          OR is_dealership_owner(auth.uid())
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 4. RPC: create_task_with_assignees
--    Creates a task + populates task_assignees in one atomic call.
--    assigned_to set to first assignee for backward compat.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_task_with_assignees(
  task_payload  JSONB,
  assignee_ids  UUID[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_task_id  UUID;
  v_dealership_id UUID;
  v_caller_id    UUID := auth.uid();
  v_assignee_id  UUID;
BEGIN
  -- Validate: at least one assignee required
  IF assignee_ids IS NULL OR array_length(assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Resolve dealership_id from payload or caller profile
  v_dealership_id := (task_payload->>'dealership_id')::UUID;
  IF v_dealership_id IS NULL THEN
    SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = v_caller_id;
  END IF;

  -- Caller must belong to this dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_caller_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Access denied: caller does not belong to dealership';
  END IF;

  -- Dealership must be active
  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  -- All assignees must belong to the same dealership
  IF EXISTS (
    SELECT 1 FROM unnest(assignee_ids) AS aid
    WHERE NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = aid AND p.dealership_id = v_dealership_id
    )
  ) THEN
    RAISE EXCEPTION 'All assignees must belong to the same dealership';
  END IF;

  -- Insert the task; assigned_to = first assignee for legacy compat
  INSERT INTO public.tasks (
    dealership_id,
    title,
    description,
    task_type,
    priority,
    status,
    due_date,
    related_customer_id,
    related_car_id,
    related_sale_id,
    created_by,
    assigned_to,
    recurrence_type,
    recurrence_interval,
    recurrence_end_date
  ) VALUES (
    v_dealership_id,
    task_payload->>'title',
    task_payload->>'description',
    task_payload->>'task_type',
    COALESCE(task_payload->>'priority', 'medium'),
    COALESCE(task_payload->>'status', 'pending'),
    (task_payload->>'due_date')::TIMESTAMPTZ,
    (task_payload->>'related_customer_id')::UUID,
    (task_payload->>'related_car_id')::UUID,
    (task_payload->>'related_sale_id')::UUID,
    v_caller_id,
    assignee_ids[1],  -- first assignee for backward compat
    COALESCE(task_payload->>'recurrence_type', 'none'),
    COALESCE((task_payload->>'recurrence_interval')::INTEGER, 1),
    (task_payload->>'recurrence_end_date')::TIMESTAMPTZ
  )
  RETURNING id INTO v_new_task_id;

  -- Populate junction table (ON CONFLICT DO NOTHING handles the sync trigger
  -- which may have already inserted assignee[1] via assigned_to)
  FOREACH v_assignee_id IN ARRAY assignee_ids
  LOOP
    INSERT INTO public.task_assignees (task_id, user_id)
    VALUES (v_new_task_id, v_assignee_id)
    ON CONFLICT (task_id, user_id) DO NOTHING;
  END LOOP;

  RETURN v_new_task_id;
END;
$$;

-- ============================================================================
-- 5. RPC: update_task_assignees
--    Diff-based: removes dropped assignees, adds new ones.
--    Syncs assigned_to = first remaining assignee.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_task_assignees(
  p_task_id      UUID,
  p_assignee_ids UUID[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id     UUID := auth.uid();
  v_dealership_id UUID;
  v_assignee_id   UUID;
BEGIN
  -- Validate: at least one assignee required
  IF p_assignee_ids IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Fetch task metadata
  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = p_task_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  -- Caller must be task creator or dealership owner
  IF NOT EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = p_task_id
      AND (t.created_by = v_caller_id OR is_dealership_owner(v_caller_id))
  ) AND NOT is_saas_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Access denied: must be task creator or dealership owner';
  END IF;

  -- Dealership must be active
  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  -- All new assignees must belong to the same dealership
  IF EXISTS (
    SELECT 1 FROM unnest(p_assignee_ids) AS aid
    WHERE NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = aid AND p.dealership_id = v_dealership_id
    )
  ) THEN
    RAISE EXCEPTION 'All assignees must belong to the same dealership';
  END IF;

  -- Delete removed assignees (those currently in table but not in new list)
  DELETE FROM public.task_assignees
  WHERE task_id = p_task_id
    AND user_id <> ALL(p_assignee_ids);

  -- Insert new assignees (those in new list but not yet in table)
  FOREACH v_assignee_id IN ARRAY p_assignee_ids
  LOOP
    INSERT INTO public.task_assignees (task_id, user_id)
    VALUES (p_task_id, v_assignee_id)
    ON CONFLICT (task_id, user_id) DO NOTHING;
  END LOOP;

  -- Sync assigned_to = first assignee in the provided list
  UPDATE public.tasks
  SET assigned_to = p_assignee_ids[1]
  WHERE id = p_task_id;
END;
$$;

-- ============================================================================
-- 6. RPC: complete_assigned_task
--    Allows any assignee to complete (or cancel) a task.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.complete_assigned_task(
  p_task_id UUID,
  p_status  TEXT DEFAULT 'completed'
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id     UUID := auth.uid();
  v_dealership_id UUID;
BEGIN
  -- Validate status value
  IF p_status NOT IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: must be completed or cancelled';
  END IF;

  -- Fetch task metadata
  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = p_task_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  -- Dealership must be active
  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  -- Caller must be in task_assignees
  IF NOT EXISTS (
    SELECT 1 FROM public.task_assignees
    WHERE task_id = p_task_id AND user_id = v_caller_id
  ) AND NOT is_saas_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Access denied: you are not assigned to this task';
  END IF;

  -- Update task status and completed_at (set only when completing, not cancelling)
  UPDATE public.tasks
  SET
    status       = p_status,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE completed_at END
  WHERE id = p_task_id;
END;
$$;

-- ============================================================================
-- 7. UPDATE tasks RLS UPDATE policy
--    Remove assigned_to = auth.uid() condition.
--    Agents complete tasks via complete_assigned_task RPC instead.
-- ============================================================================

DROP POLICY IF EXISTS "Users update own tasks" ON public.tasks;
CREATE POLICY "Users update own tasks"
  ON public.tasks FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND (
        created_by = auth.uid()
        OR is_dealership_owner(auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- SECURITY DEFINER trigger context
  );

-- ============================================================================
-- 8. SYNC TRIGGER: auto-insert into task_assignees when assigned_to changes
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_sync_task_assignees()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN
    INSERT INTO public.task_assignees (task_id, user_id)
    VALUES (NEW.id, NEW.assigned_to)
    ON CONFLICT (task_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_task_assignees ON public.tasks;
CREATE TRIGGER trg_sync_task_assignees
  AFTER INSERT OR UPDATE OF assigned_to ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_sync_task_assignees();

-- ============================================================================
-- 9. Make assigned_to nullable (transition support)
-- ============================================================================

ALTER TABLE public.tasks ALTER COLUMN assigned_to DROP NOT NULL;

-- ============================================================================
-- 10. UPDATE notify_task_assigned — notify ALL assignees except creator
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_name TEXT;
  v_assignee     RECORD;
BEGIN
  SELECT full_name INTO v_creator_name
  FROM public.profiles WHERE id = NEW.created_by;

  -- Notify every assignee in task_assignees except the creator
  FOR v_assignee IN
    SELECT ta.user_id
    FROM public.task_assignees ta
    WHERE ta.task_id = NEW.id
      AND ta.user_id <> NEW.created_by
  LOOP
    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      v_assignee.user_id,
      NEW.dealership_id,
      'task_assigned',
      'Task nou asignat',
      v_creator_name || ' ți-a asignat task-ul: ' || NEW.title,
      '/tasks',
      'task',
      NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_task_assigned ON public.tasks;
CREATE TRIGGER trigger_notify_task_assigned
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_task_assigned();

-- ============================================================================
-- 11. UPDATE notify_overdue_tasks — loop over task_assignees per overdue task
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task     RECORD;
  v_assignee RECORD;
BEGIN
  FOR v_task IN
    SELECT t.id, t.title, t.dealership_id, t.due_date
    FROM public.tasks t
    WHERE t.status NOT IN ('completed', 'cancelled')
      AND t.due_date IS NOT NULL
      AND t.due_date < NOW()
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.related_entity_id = t.id
          AND n.related_entity_type = 'task'
          AND n.type = 'task_overdue'
          AND n.created_at > NOW() - INTERVAL '24 hours'
      )
  LOOP
    FOR v_assignee IN
      SELECT ta.user_id
      FROM public.task_assignees ta
      WHERE ta.task_id = v_task.id
    LOOP
      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        v_assignee.user_id,
        v_task.dealership_id,
        'task_overdue',
        'Task restant!',
        'Task-ul "' || v_task.title || '" a depășit data scadenței.',
        '/tasks',
        'task',
        v_task.id
      );
    END LOOP;
  END LOOP;
END;
$$;

-- ============================================================================
-- 12. UPDATE create_next_recurring_task — copy task_assignees to new instance
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_next_recurring_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_due        TIMESTAMPTZ;
  v_new_task_id   UUID;
BEGIN
  -- Only trigger when a recurring task is completed
  IF NEW.status = 'completed' AND OLD.status != 'completed'
     AND NEW.recurrence_type != 'none' AND NEW.recurrence_type IS NOT NULL
  THEN
    -- Calculate next due date
    CASE NEW.recurrence_type
      WHEN 'daily'   THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' days')::INTERVAL;
      WHEN 'weekly'  THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval * 7 || ' days')::INTERVAL;
      WHEN 'monthly' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' months')::INTERVAL;
      ELSE next_due := NULL;
    END CASE;

    -- Check if within recurrence end date
    IF next_due IS NOT NULL AND (NEW.recurrence_end_date IS NULL OR next_due <= NEW.recurrence_end_date) THEN
      INSERT INTO public.tasks (
        dealership_id, title, description, task_type, priority, status,
        created_by, assigned_to, related_customer_id, related_car_id,
        due_date, recurrence_type, recurrence_interval, recurrence_end_date,
        parent_task_id, is_recurring_instance
      ) VALUES (
        NEW.dealership_id, NEW.title, NEW.description, NEW.task_type, NEW.priority, 'pending',
        NEW.created_by, NEW.assigned_to, NEW.related_customer_id, NEW.related_car_id,
        next_due, NEW.recurrence_type, NEW.recurrence_interval, NEW.recurrence_end_date,
        COALESCE(NEW.parent_task_id, NEW.id), TRUE
      )
      RETURNING id INTO v_new_task_id;

      -- Copy all assignees from the completed task to the new recurring instance
      INSERT INTO public.task_assignees (task_id, user_id, created_at)
      SELECT v_new_task_id, ta.user_id, now()
      FROM public.task_assignees ta
      WHERE ta.task_id = NEW.id
      ON CONFLICT (task_id, user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_create_next_recurring_task ON public.tasks;
CREATE TRIGGER trigger_create_next_recurring_task
  AFTER UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.create_next_recurring_task();

-- ============================================================================
-- 13. task_assignees history trigger
--     Logs agent added / agent removed to task_history
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_log_task_assignee_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_agent_name    TEXT;
BEGIN
  -- Get dealership_id from the parent task
  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = COALESCE(NEW.task_id, OLD.task_id);

  IF TG_OP = 'INSERT' THEN
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = NEW.user_id;

    INSERT INTO public.task_history (
      task_id, dealership_id, changed_by, action, field_name, new_value, description
    ) VALUES (
      NEW.task_id,
      v_dealership_id,
      COALESCE(auth.uid(), NEW.user_id),
      'assigned',
      'task_assignees',
      NEW.user_id::TEXT,
      'Agent adăugat: ' || COALESCE(v_agent_name, NEW.user_id::TEXT)
    );

  ELSIF TG_OP = 'DELETE' THEN
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = OLD.user_id;

    INSERT INTO public.task_history (
      task_id, dealership_id, changed_by, action, field_name, old_value, description
    ) VALUES (
      OLD.task_id,
      v_dealership_id,
      COALESCE(auth.uid(), OLD.user_id),
      'assigned',
      'task_assignees',
      OLD.user_id::TEXT,
      'Agent eliminat: ' || COALESCE(v_agent_name, OLD.user_id::TEXT)
    );
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_log_task_assignee_change ON public.task_assignees;
CREATE TRIGGER trg_log_task_assignee_change
  AFTER INSERT OR DELETE ON public.task_assignees
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_log_task_assignee_change();

-- ============================================================================
-- 14. UPDATE get_agent_performance — task counting via task_assignees JOIN
--     All other metrics (sales, test_drives, deals, customers, streaks,
--     achievements) kept exactly as-is.
-- ============================================================================

CREATE OR REPLACE FUNCTION get_agent_performance(
  p_dealership_id uuid,
  p_agent_id      uuid,
  p_period_start  date,
  p_period_end    date
)
RETURNS json LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_result            json;
  v_sales_count       int;
  v_revenue           numeric;
  v_td_completed      int;
  v_deals_won         int;
  v_new_customers     int;
  v_task_total        int;
  v_task_completed    int;
  v_task_rate         numeric;
  v_streak_current    int;
  v_streak_longest    int;
  v_achievement_count int;
  v_period_start_ts   timestamptz;
  v_period_end_ts     timestamptz;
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
  v_period_end_ts   := (p_period_end + 1)::date AT TIME ZONE 'Europe/Bucharest';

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

  -- Task completion rate — via task_assignees JOIN (multi-agent aware)
  SELECT
    count(*),
    count(*) FILTER (WHERE t.status = 'completed')
  INTO v_task_total, v_task_completed
  FROM public.tasks t
  INNER JOIN public.task_assignees ta ON ta.task_id = t.id
  WHERE ta.user_id = p_agent_id
    AND t.dealership_id = p_dealership_id
    AND t.created_at >= v_period_start_ts
    AND t.created_at < v_period_end_ts;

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
      'sales_count',           v_sales_count,
      'revenue',               v_revenue,
      'test_drives_completed', v_td_completed,
      'deals_won',             v_deals_won,
      'new_customers',         v_new_customers,
      'task_completion_rate',  v_task_rate
    ),
    'targets', (
      SELECT json_object_agg(m, tv) FROM (
        SELECT DISTINCT ON (t.metric)
          t.metric     AS m,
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

-- ============================================================================
-- 15. GRANT EXECUTE on new RPCs
-- ============================================================================

REVOKE EXECUTE ON FUNCTION public.create_task_with_assignees(JSONB, UUID[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_task_assignees(UUID, UUID[]) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.complete_assigned_task(UUID, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_task_with_assignees(JSONB, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_task_assignees(UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_assigned_task(UUID, TEXT) TO authenticated;

-- ============================================================================
-- 16. UPDATE fn_pipeline_won_to_sale — also populate task_assignees for PDI task
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id    UUID;
  v_pdi_task_id UUID;
BEGIN
  -- Tenant guard: verify dealership_id is valid before creating sale
  IF NOT EXISTS (SELECT 1 FROM dealerships WHERE id = NEW.dealership_id) THEN
    RAISE WARNING 'Pipeline deal % references invalid dealership %', NEW.id, NEW.dealership_id;
    RETURN NEW;
  END IF;

  INSERT INTO sales (
    dealership_id, pipeline_deal_id, car_id, customer_id, agent_id,
    sale_price, contract_signed_at
  ) VALUES (
    NEW.dealership_id, NEW.id, NEW.car_id, NEW.customer_id, NEW.assigned_to,
    COALESCE(NEW.expected_price, 0), now()
  )
  ON CONFLICT (pipeline_deal_id) DO NOTHING
  RETURNING id INTO v_sale_id;

  -- Auto-create PDI task only if a sale was actually inserted
  IF v_sale_id IS NOT NULL THEN
    INSERT INTO tasks (
      dealership_id,
      title,
      description,
      task_type,
      priority,
      status,
      assigned_to,
      created_by,
      related_sale_id,
      related_customer_id,
      related_car_id,
      due_date
    ) VALUES (
      NEW.dealership_id,
      'PDI - Pre-Delivery Inspection',
      'Efectuează inspecția pre-livrare pentru mașina vândută',
      'delivery',
      'high',
      'pending',
      NEW.assigned_to,
      NEW.assigned_to,
      v_sale_id,
      NEW.customer_id,
      NEW.car_id,
      now() + INTERVAL '3 days'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_pdi_task_id;

    -- Populate task_assignees for the new PDI task
    IF v_pdi_task_id IS NOT NULL AND NEW.assigned_to IS NOT NULL THEN
      INSERT INTO task_assignees (task_id, user_id)
      VALUES (v_pdi_task_id, NEW.assigned_to)
      ON CONFLICT (task_id, user_id) DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMIT;
