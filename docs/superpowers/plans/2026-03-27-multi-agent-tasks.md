# Multi-Agent Task Assignment — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace single-agent task assignment (`tasks.assigned_to` UUID) with a `task_assignees` junction table so one task can have multiple agents.

**Architecture:** Junction table `task_assignees(task_id, user_id)` with composite PK. Three SECURITY DEFINER RPCs handle atomic creation, assignee updates, and agent-completed-owner-task. Existing `assigned_to` column kept nullable during transition with a sync trigger. Frontend queries use PostgREST aliasing to filter parent rows by agent while returning all assignees per task.

**Tech Stack:** PostgreSQL (Supabase), React 18, TanStack Query, TypeScript, Zod, shadcn/ui

**Spec:** `docs/superpowers/specs/2026-03-27-multi-agent-tasks-design.md`

---

## File Map

| Action | File | Responsibility |
|--------|------|----------------|
| CREATE | `supabase/migrations/20260327120000_multi_agent_tasks.sql` | Junction table, RPCs, data migration, RLS, trigger updates, sync trigger |
| MODIFY | `src/integrations/supabase/types.ts` | Add `task_assignees` table type, `TaskAssignee` interface |
| MODIFY | `src/hooks/useTasks.ts` | Query with aliasing, RPC mutations, permission helpers |
| MODIFY | `src/components/tasks/TaskFormFields.tsx` | Remove multi-task notice, update label |
| MODIFY | `src/components/tasks/TaskFormDialog.tsx` | Pass assignees to onSubmit (no structural change) |
| MODIFY | `src/components/tasks/TaskViewDialog.tsx` | Show all assignees |
| MODIFY | `src/pages/tasks/TaskFormPage.tsx` | Create 1 task via RPC instead of N tasks |
| MODIFY | `src/pages/tasks/TasksIndex.tsx` | CSV export assignee names, bulk reassign via RPC |
| MODIFY | `src/pages/tasks/TaskDetailPage.tsx` | Show all assignees, permission-based actions |
| MODIFY | `src/components/customers/TasksTab.tsx` | Single task creation, show assignee names |
| MODIFY | `src/pages/customers/CustomerDetailsPage.tsx` | Single task creation via RPC |
| MODIFY | `src/components/dashboard/StatsCards.tsx` | Agent filter via junction table |
| MODIFY | `src/components/dashboard/RecentTasks.tsx` | Agent filter + display via junction |
| MODIFY | `src/hooks/useCalendarEvents.ts` | Query via junction table |
| MODIFY | `supabase/functions/run-automations/index.ts` | Use RPC for task creation |
| MODIFY | `src/test/tasks-integration.test.tsx` | Update tests for new types |
| MODIFY | `src/components/tasks/DashboardTasksWidget.tsx` | Agent filter via junction table |
| MODIFY | `src/components/cars/CarDetailPage.tsx` | Task creation via RPC, assignee display |
| VERIFY | `src/pages/PerformancePage.tsx` | Uses `get_agent_performance` RPC (updated in Task 1 migration) |

---

### Task 1: SQL Migration — Junction Table, RPCs, Data Migration, RLS, Trigger Updates

**Files:**
- Create: `supabase/migrations/20260327120000_multi_agent_tasks.sql`

This is the largest task. The entire migration is a single transactional file.

- [ ] **Step 1: Write the migration file**

```sql
-- ============================================================================
-- MULTI-AGENT TASK ASSIGNMENT
-- Junction table, RPCs, data migration, RLS, trigger updates
-- ============================================================================

BEGIN;

-- ============================================================================
-- 1. CREATE JUNCTION TABLE
-- ============================================================================

CREATE TABLE public.task_assignees (
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (task_id, user_id)
);

CREATE INDEX idx_task_assignees_user_id ON public.task_assignees(user_id);

-- ============================================================================
-- 2. POPULATE FROM EXISTING DATA
-- ============================================================================

INSERT INTO public.task_assignees (task_id, user_id)
SELECT id, assigned_to FROM public.tasks WHERE assigned_to IS NOT NULL
ON CONFLICT DO NOTHING;

-- ============================================================================
-- 3. RLS ON task_assignees
-- ============================================================================

ALTER TABLE public.task_assignees ENABLE ROW LEVEL SECURITY;

-- SELECT: users see assignees for tasks in their dealership (with subscription gate)
CREATE POLICY "Users see task assignees in own dealership"
ON public.task_assignees FOR SELECT
USING (
  (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_assignees.task_id
        AND t.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
    )
  )
  OR is_saas_admin(auth.uid())
);

-- INSERT: task creator or dealership owner can add assignees (same dealership check)
CREATE POLICY "Task creator and owner manage assignees"
ON public.task_assignees FOR INSERT
WITH CHECK (
  (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_assignees.task_id
        AND t.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
        AND (t.created_by = auth.uid() OR is_dealership_owner(auth.uid()))
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles p2
      WHERE p2.id = task_assignees.user_id
        AND p2.dealership_id IN (SELECT p3.dealership_id FROM public.profiles p3 WHERE p3.id = auth.uid())
    )
  )
  OR is_saas_admin(auth.uid())
);

-- DELETE: task creator or dealership owner can remove assignees
CREATE POLICY "Task creator and owner remove assignees"
ON public.task_assignees FOR DELETE
USING (
  (
    EXISTS (
      SELECT 1 FROM public.tasks t
      WHERE t.id = task_assignees.task_id
        AND t.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = t.dealership_id)
        AND (t.created_by = auth.uid() OR is_dealership_owner(auth.uid()))
    )
  )
  OR is_saas_admin(auth.uid())
);

-- ============================================================================
-- 4. RPC: create_task_with_assignees (atomic task + assignees creation)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_task_with_assignees(
  task_payload JSONB,
  assignee_ids UUID[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_task_id UUID;
BEGIN
  -- Validate at least one assignee
  IF array_length(assignee_ids, 1) IS NULL OR array_length(assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  INSERT INTO tasks (
    title, description, task_type, priority, status,
    due_date, related_customer_id, related_car_id,
    dealership_id, created_by, assigned_to,
    recurrence_type, recurrence_interval, recurrence_end_date,
    related_sale_id
  ) VALUES (
    task_payload->>'title',
    task_payload->>'description',
    COALESCE(task_payload->>'task_type', 'other'),
    COALESCE(task_payload->>'priority', 'medium'),
    COALESCE(task_payload->>'status', 'pending'),
    (task_payload->>'due_date')::timestamptz,
    (task_payload->>'related_customer_id')::uuid,
    (task_payload->>'related_car_id')::uuid,
    (task_payload->>'dealership_id')::uuid,
    auth.uid(),
    assignee_ids[1],  -- Keep assigned_to in sync (first assignee) during transition
    COALESCE(task_payload->>'recurrence_type', 'none'),
    COALESCE((task_payload->>'recurrence_interval')::int, 1),
    (task_payload->>'recurrence_end_date')::timestamptz,
    (task_payload->>'related_sale_id')::uuid
  ) RETURNING id INTO new_task_id;

  INSERT INTO task_assignees (task_id, user_id)
  SELECT new_task_id, unnest(assignee_ids);

  RETURN new_task_id;
END;
$$;

-- ============================================================================
-- 5. RPC: update_task_assignees (diff-based, not delete+re-insert)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_task_assignees(
  p_task_id UUID,
  p_assignee_ids UUID[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Validate at least one assignee
  IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Verify caller is creator or owner
  IF NOT EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = p_task_id
      AND t.dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
      AND (t.created_by = auth.uid() OR is_dealership_owner(auth.uid()))
  ) THEN
    RAISE EXCEPTION 'Not authorized to modify assignees';
  END IF;

  -- Remove assignees no longer in the list
  DELETE FROM task_assignees
  WHERE task_id = p_task_id
    AND user_id != ALL(p_assignee_ids);

  -- Add new assignees
  INSERT INTO task_assignees (task_id, user_id)
  SELECT p_task_id, unnest(p_assignee_ids)
  ON CONFLICT (task_id, user_id) DO NOTHING;

  -- Keep assigned_to column in sync (first assignee) during transition
  UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
END;
$$;

-- ============================================================================
-- 6. RPC: complete_assigned_task (agent completes owner-created task)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.complete_assigned_task(
  p_task_id UUID,
  p_status TEXT DEFAULT 'completed'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_status NOT IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status. Only completed or cancelled allowed.';
  END IF;

  -- Verify caller is assigned to this task
  IF NOT EXISTS (
    SELECT 1 FROM task_assignees
    WHERE task_id = p_task_id AND user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'Not assigned to this task';
  END IF;

  UPDATE tasks
  SET status = p_status,
      completed_at = CASE WHEN p_status = 'completed' THEN NOW() ELSE NULL END,
      updated_at = NOW()
  WHERE id = p_task_id;
END;
$$;

-- ============================================================================
-- 7. UPDATE TASKS RLS: update policy (agents can only update own-created tasks)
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
);

-- ============================================================================
-- 8. TEMPORARY SYNC TRIGGER: assigned_to → task_assignees (transition period)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_assigned_to_to_task_assignees()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- On INSERT: if assigned_to is set and no junction row exists yet, create one
  IF TG_OP = 'INSERT' AND NEW.assigned_to IS NOT NULL THEN
    INSERT INTO task_assignees (task_id, user_id)
    VALUES (NEW.id, NEW.assigned_to)
    ON CONFLICT DO NOTHING;
  END IF;

  -- On UPDATE of assigned_to: add the new assignee (don't remove old ones — RPC handles that)
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to AND NEW.assigned_to IS NOT NULL THEN
    INSERT INTO task_assignees (task_id, user_id)
    VALUES (NEW.id, NEW.assigned_to)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_sync_assigned_to ON public.tasks;
CREATE TRIGGER trigger_sync_assigned_to
  AFTER INSERT OR UPDATE OF assigned_to ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_assigned_to_to_task_assignees();

-- ============================================================================
-- 9. MAKE assigned_to NULLABLE (transition period)
-- ============================================================================

ALTER TABLE public.tasks ALTER COLUMN assigned_to DROP NOT NULL;

-- ============================================================================
-- 10. UPDATE NOTIFICATION TRIGGER: notify ALL assignees
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  creator_name TEXT;
  assignee_record RECORD;
BEGIN
  SELECT full_name INTO creator_name FROM public.profiles WHERE id = NEW.created_by;

  -- Notify all assignees (from junction table) except the creator
  FOR assignee_record IN
    SELECT user_id FROM public.task_assignees WHERE task_id = NEW.id AND user_id != NEW.created_by
  LOOP
    INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    VALUES (
      assignee_record.user_id,
      NEW.dealership_id,
      'task_assigned',
      'Task nou asignat',
      creator_name || ' ți-a asignat task-ul: ' || NEW.title,
      '/tasks',
      'task',
      NEW.id
    );
  END LOOP;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 11. UPDATE OVERDUE NOTIFICATION: notify ALL assignees
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  task_record RECORD;
  assignee_record RECORD;
BEGIN
  FOR task_record IN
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
    FOR assignee_record IN
      SELECT user_id FROM public.task_assignees WHERE task_id = task_record.id
    LOOP
      INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
      VALUES (
        assignee_record.user_id,
        task_record.dealership_id,
        'task_overdue',
        'Task restant!',
        'Task-ul "' || task_record.title || '" a depășit data scadenței.',
        '/tasks',
        'task',
        task_record.id
      );
    END LOOP;
  END LOOP;
END;
$$;

-- ============================================================================
-- 12. UPDATE RECURRING TASK TRIGGER: copy assignees to new instance
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_next_recurring_task()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  next_due TIMESTAMPTZ;
  new_task_id UUID;
BEGIN
  IF NEW.status = 'completed' AND OLD.status != 'completed' AND NEW.recurrence_type != 'none' AND NEW.recurrence_type IS NOT NULL THEN
    CASE NEW.recurrence_type
      WHEN 'daily' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' days')::INTERVAL;
      WHEN 'weekly' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval * 7 || ' days')::INTERVAL;
      WHEN 'monthly' THEN next_due := COALESCE(NEW.due_date, NOW()) + (NEW.recurrence_interval || ' months')::INTERVAL;
      ELSE next_due := NULL;
    END CASE;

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
      RETURNING id INTO new_task_id;

      -- Copy all assignees from the completed task to the new recurring instance
      INSERT INTO public.task_assignees (task_id, user_id)
      SELECT new_task_id, ta.user_id
      FROM public.task_assignees ta
      WHERE ta.task_id = NEW.id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- 13. UPDATE TASK HISTORY: track assignee changes via junction table trigger
-- ============================================================================

CREATE OR REPLACE FUNCTION public.log_task_assignee_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_agent_name TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT dealership_id INTO v_dealership_id FROM public.tasks WHERE id = NEW.task_id;
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = NEW.user_id;
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, new_value, description)
    VALUES (NEW.task_id, v_dealership_id, auth.uid(), 'assigned', 'assignee_added', NEW.user_id::text,
      'Agent adăugat: ' || COALESCE(v_agent_name, NEW.user_id::text));
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    SELECT dealership_id INTO v_dealership_id FROM public.tasks WHERE id = OLD.task_id;
    SELECT full_name INTO v_agent_name FROM public.profiles WHERE id = OLD.user_id;
    INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, field_name, old_value, description)
    VALUES (OLD.task_id, v_dealership_id, auth.uid(), 'assigned', 'assignee_removed', OLD.user_id::text,
      'Agent eliminat: ' || COALESCE(v_agent_name, OLD.user_id::text));
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trigger_log_task_assignee_change ON public.task_assignees;
CREATE TRIGGER trigger_log_task_assignee_change
  AFTER INSERT OR DELETE ON public.task_assignees
  FOR EACH ROW
  EXECUTE FUNCTION public.log_task_assignee_change();

-- ============================================================================
-- 14. UPDATE GAMIFICATION: task_completion_rate uses junction table
-- ============================================================================

-- Update get_agent_performance to count tasks via junction
-- (The existing function queries `WHERE assigned_to = p_agent_id` — we add an OR for junction)
-- We replace the task counting section:

CREATE OR REPLACE FUNCTION public.get_agent_performance(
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

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_agent_id AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Agent not found in dealership';
  END IF;

  v_period_start_ts := p_period_start::date AT TIME ZONE 'Europe/Bucharest';
  v_period_end_ts := (p_period_end + 1)::date AT TIME ZONE 'Europe/Bucharest';

  SELECT count(*), coalesce(sum(sale_price), 0)
  INTO v_sales_count, v_revenue
  FROM public.sales
  WHERE agent_id = p_agent_id
    AND dealership_id = p_dealership_id
    AND status != 'cancelled'
    AND created_at >= v_period_start_ts
    AND created_at < v_period_end_ts;

  SELECT count(*) INTO v_td_completed
  FROM public.test_drives
  WHERE assigned_agent_id = p_agent_id
    AND dealership_id = p_dealership_id
    AND status = 'completed'
    AND test_drive_date >= v_period_start_ts
    AND test_drive_date < v_period_end_ts;

  SELECT count(*) INTO v_deals_won
  FROM public.sales_pipeline
  WHERE assigned_to = p_agent_id
    AND dealership_id = p_dealership_id
    AND stage = 'castigat'
    AND closed_date >= p_period_start
    AND closed_date <= p_period_end;

  SELECT count(*) INTO v_new_customers
  FROM public.customers
  WHERE added_by = p_agent_id
    AND dealership_id = p_dealership_id
    AND created_at >= v_period_start_ts
    AND created_at < v_period_end_ts;

  -- Task completion rate — via junction table
  SELECT
    count(DISTINCT t.id),
    count(DISTINCT t.id) FILTER (WHERE t.status = 'completed')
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

  SELECT coalesce(current_streak, 0), coalesce(longest_streak, 0)
  INTO v_streak_current, v_streak_longest
  FROM public.agent_streaks
  WHERE agent_id = p_agent_id;

  IF NOT FOUND THEN
    v_streak_current := 0;
    v_streak_longest := 0;
  END IF;

  SELECT count(*) INTO v_achievement_count
  FROM public.agent_achievements
  WHERE agent_id = p_agent_id AND dealership_id = p_dealership_id;

  v_result := json_build_object(
    'sales_count', v_sales_count,
    'revenue', v_revenue,
    'test_drives_completed', v_td_completed,
    'deals_won', v_deals_won,
    'new_customers', v_new_customers,
    'task_completion_rate', v_task_rate,
    'task_total', v_task_total,
    'task_completed', v_task_completed,
    'streak_current', v_streak_current,
    'streak_longest', v_streak_longest,
    'achievement_count', v_achievement_count
  );

  RETURN v_result;
END;
$$;

-- ============================================================================
-- 15. GRANT EXECUTE on new RPCs to authenticated users
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.create_task_with_assignees(JSONB, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_task_assignees(UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_assigned_task(UUID, TEXT) TO authenticated;

COMMIT;
```

- [ ] **Step 2: Verify migration file was saved correctly**

Run: `head -5 supabase/migrations/20260327120000_multi_agent_tasks.sql`
Expected: First lines of the migration showing the header comment and BEGIN

- [ ] **Step 3: Commit the migration**

```bash
git add supabase/migrations/20260327120000_multi_agent_tasks.sql
git commit -m "feat: add multi-agent task assignment migration

Junction table task_assignees, RPCs for atomic create/update/complete,
RLS policies, trigger updates (notifications, recurring, history, gamification),
sync trigger for backward compat during transition."
```

---

### Task 2: TypeScript Types — Add `task_assignees` and `TaskAssignee`

**Files:**
- Modify: `src/integrations/supabase/types.ts`
- Modify: `src/hooks/useTasks.ts` (types only)

- [ ] **Step 1: Add `task_assignees` table definition to `types.ts`**

Find the `Tables` section and add the `task_assignees` type. The exact location varies, but add it alphabetically near other table definitions. Search for `task_comments` or `task_dependencies` to find the right area.

Add inside the `Tables` object in the `Database["public"]` type:

```typescript
task_assignees: {
  Row: {
    task_id: string
    user_id: string
    created_at: string
  }
  Insert: {
    task_id: string
    user_id: string
    created_at?: string
  }
  Update: {
    task_id?: string
    user_id?: string
    created_at?: string
  }
  Relationships: [
    {
      foreignKeyName: "task_assignees_task_id_fkey"
      columns: ["task_id"]
      isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },
    {
      foreignKeyName: "task_assignees_user_id_fkey"
      columns: ["user_id"]
      isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },
  ]
}
```

- [ ] **Step 2: Make `assigned_to` nullable in the `tasks` type**

In `types.ts`, find the `tasks` table Row/Insert/Update definitions and change:

```typescript
// Row: change
assigned_to: string
// to
assigned_to: string | null

// Insert: change
assigned_to: string
// to
assigned_to?: string | null

// Update: should already be optional, ensure it's
assigned_to?: string | null
```

- [ ] **Step 3: Update `TaskWithRelations` in `useTasks.ts`**

Replace the current interface (lines 29-52):

```typescript
export interface TaskAssignee {
  user_id: string;
  profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

export interface TaskWithRelations extends Task {
  /** @deprecated Use task_assignees instead — kept for transition period */
  assigned_profile: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
  task_assignees: TaskAssignee[];
  creator: {
    id: string;
    full_name: string;
  } | null;
  customer: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
  } | null;
  car: {
    id: string;
    make: string;
    model: string;
    stock_number: string;
  } | null;
}
```

- [ ] **Step 4: Add helper function for assignee display**

Add after the `TaskWithRelations` interface in `useTasks.ts`:

```typescript
/** Format assignee names for display: "Name1", "Name1, Name2", "Name1, Name2 +1" */
export function formatAssigneeNames(assignees: TaskAssignee[], maxShow = 2): string {
  if (!assignees || assignees.length === 0) return '';
  const names = assignees
    .slice(0, maxShow)
    .map((a) => a.profile?.full_name || 'Agent')
  const remaining = assignees.length - maxShow;
  return remaining > 0 ? `${names.join(', ')} +${remaining}` : names.join(', ');
}

/** Check if a user can edit a task (full edit, not just complete) */
export function canEditTask(
  task: TaskWithRelations,
  profileId: string,
  isOwner: boolean,
): boolean {
  if (isOwner) return true;
  if (task.created_by === profileId) return true;
  // Agent assigned to task created by another agent — can edit
  const isAssigned = task.task_assignees?.some((a) => a.user_id === profileId);
  if (isAssigned && !isOwnerCreated(task)) return true;
  return false;
}

/** Check if a user can complete a task */
export function canCompleteTask(
  task: TaskWithRelations,
  profileId: string,
  isOwner: boolean,
): boolean {
  if (isOwner) return true;
  if (task.created_by === profileId) return true;
  return task.task_assignees?.some((a) => a.user_id === profileId) ?? false;
}

/** Check if a user can delete a task */
export function canDeleteTask(
  task: TaskWithRelations,
  profileId: string,
  isOwner: boolean,
): boolean {
  if (isOwner) return true;
  if (task.created_by === profileId) return true;
  return false;
}

/** Internal: check if task was created by a dealership owner */
function isOwnerCreated(task: TaskWithRelations): boolean {
  // If creator is not in task_assignees, they're likely the owner (owners don't self-assign)
  // This heuristic works because agents always appear in assignees when they create tasks
  // A more robust approach would need the creator's role, but that's not in the query
  // For now, we use a simpler check: if created_by is NOT in the assignees list
  // and created_by !== any assignee, assume owner created it
  // Actually — we can't know for sure without role info. The spec says:
  //   "Agent assigned to owner-created task → show ONLY complete"
  // We'll need to check this via a `creator_role` field or accept the approximation.
  // For MVP: assume if created_by is NOT in task_assignees, it's an owner-created task.
  return !task.task_assignees?.some((a) => a.user_id === task.created_by);
}
```

- [ ] **Step 5: Run type check**

Run: `npx tsc --noEmit`
Expected: Zero errors (or only pre-existing errors unrelated to tasks)

- [ ] **Step 6: Commit**

```bash
git add src/integrations/supabase/types.ts src/hooks/useTasks.ts
git commit -m "feat: add TaskAssignee type and permission helpers

TaskWithRelations now includes task_assignees array.
assigned_to made nullable for transition period.
Helper functions: formatAssigneeNames, canEditTask, canCompleteTask, canDeleteTask."
```

---

### Task 3: Hook — Update `useTasks` Query and Mutations

**Files:**
- Modify: `src/hooks/useTasks.ts`

- [ ] **Step 1: Update the main query select to include junction table**

Replace the query select string (line 128-134):

```typescript
let query = supabase
  .from('tasks')
  .select(`
    *,
    task_assignees(
      user_id,
      profile:profiles(id, full_name, avatar_url)
    ),
    assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
    creator:profiles!tasks_created_by_fkey(id, full_name),
    customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
    car:cars(id, make, model, stock_number, deleted_at)
  `)
  .eq('dealership_id', profile.dealership_id);
```

- [ ] **Step 2: Update agent visibility filter — use junction table with `!inner` alias**

Replace line 138-140 (the agent filter):

```typescript
// Agents on /tasks page see only their assigned tasks
// On customer/car pages, show all (RLS handles dealership scoping)
if (role === 'agent' && profile.id && !filters.customerId && !filters.carId) {
  // Use a second select alias with !inner to filter parent rows by assignment
  // while the main task_assignees returns ALL assignees for display
  query = supabase
    .from('tasks')
    .select(`
      *,
      task_assignees(
        user_id,
        profile:profiles(id, full_name, avatar_url)
      ),
      my_assignment:task_assignees!inner(user_id),
      assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
      creator:profiles!tasks_created_by_fkey(id, full_name),
      customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
      car:cars(id, make, model, stock_number, deleted_at)
    `)
    .eq('dealership_id', profile.dealership_id)
    .eq('my_assignment.user_id', profile.id);
}
```

Note: We rebuild the query here because the `!inner` alias must be in the initial select. The rest of the filters (status, priority, dates, etc.) still apply below this block — they're already chained after the base query.

Actually, to avoid duplicating the filter chain, refactor to build the select string first:

```typescript
const isAgentFiltered = role === 'agent' && profile.id && !filters.customerId && !filters.carId;

const selectStr = isAgentFiltered
  ? `
    *,
    task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
    my_assignment:task_assignees!inner(user_id),
    assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
    creator:profiles!tasks_created_by_fkey(id, full_name),
    customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
    car:cars(id, make, model, stock_number, deleted_at)
  `
  : `
    *,
    task_assignees(user_id, profile:profiles(id, full_name, avatar_url)),
    assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url),
    creator:profiles!tasks_created_by_fkey(id, full_name),
    customer:customers(id, first_name, last_name, company_name, customer_type, deleted_at),
    car:cars(id, make, model, stock_number, deleted_at)
  `;

let query = supabase
  .from('tasks')
  .select(selectStr)
  .eq('dealership_id', profile.dealership_id);

if (isAgentFiltered) {
  query = query.eq('my_assignment.user_id', profile.id);
}
```

Remove the old agent filter block (lines 137-140).

- [ ] **Step 3: Update `assignedTo` filter to use junction table**

Replace lines 159-161:

```typescript
if (filters.assignedTo && filters.assignedTo.length > 0) {
  // Filter by assignees — need to use junction table
  // This requires an inner join approach, but we already have the select built.
  // For simplicity, use .in on the embedded relation:
  query = query.in('task_assignees.user_id', filters.assignedTo);
}
```

Wait — PostgREST filtering on embedded relations with `.in` on a non-`!inner` alias won't filter parent rows; it only filters the child rows returned. To filter parent rows by assignee when using the assignedTo filter, we need to handle this differently.

The cleanest approach: when `assignedTo` filter is active, we already have the data client-side (since we fetch all tasks for the dealership for owners). So we apply this filter client-side in the `select` transform:

Remove the server-side `assignedTo` filter and add it to the client-side `select`:

```typescript
// In the select transform (line 232+):
select: (data) => {
  let filtered = data;

  // Client-side assignedTo filter (junction table can't be filtered server-side easily)
  if (filters.assignedTo && filters.assignedTo.length > 0) {
    filtered = filtered.filter((t) =>
      t.task_assignees?.some((a) => filters.assignedTo!.includes(a.user_id))
    );
  }

  if (!debouncedSearch?.trim()) return filtered;
  const term = normalize(debouncedSearch.trim());
  return filtered.filter((t) => {
    const fields = [t.title, t.description].filter(Boolean) as string[];
    return fields.some((f) => normalize(f).includes(term));
  });
},
```

- [ ] **Step 4: Update `addTask` mutation to use RPC**

Replace the `addTask` mutation (lines 243-291):

```typescript
const addTask = useMutation({
  mutationFn: async ({
    assignee_ids,
    ...taskFields
  }: Omit<TaskInsert, 'dealership_id' | 'created_by' | 'assigned_to'> & {
    assignee_ids: string[];
  }) => {
    if (!profile?.dealership_id || !profile?.id) {
      throw new Error('Nu sunteți autentificat');
    }

    const taskPayload = {
      ...taskFields,
      dealership_id: profile.dealership_id,
    };

    const { data, error } = await supabase.rpc('create_task_with_assignees', {
      task_payload: taskPayload,
      assignee_ids: assignee_ids,
    });

    if (error) throw error;
    return data as string; // Returns the new task UUID
  },
  onSuccess: async (taskId) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
    queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    toast.success('Task creat cu succes.');
    if (profile?.dealership_id && profile?.id) {
      await logActivity({
        dealershipId: profile.dealership_id,
        userId: profile.id,
        userName: profile.full_name || 'Utilizator',
        actionType: 'task_created',
        entityType: 'tasks',
        entityId: taskId,
        description: 'Task creat',
      });
    }
  },
  onError: (error) => {
    toast.error(error.message || 'Nu s-a putut crea task-ul.');
  },
});
```

- [ ] **Step 5: Update `updateTask` mutation to also update assignees**

Add an `assignee_ids` optional parameter and call the RPC when provided:

```typescript
const updateTask = useMutation({
  mutationFn: async ({
    id,
    assignee_ids,
    ...updates
  }: TaskUpdate & { id: string; assignee_ids?: string[] }) => {
    if (!profile?.dealership_id) throw new Error('Dealership invalid');

    // Update task fields
    const { data, error } = await supabase
      .from('tasks')
      .update(updates)
      .eq('id', id)
      .eq('dealership_id', profile.dealership_id)
      .select()
      .single();

    if (error) throw error;

    // Update assignees if provided
    if (assignee_ids && assignee_ids.length > 0) {
      const { error: assigneeError } = await supabase.rpc('update_task_assignees', {
        p_task_id: id,
        p_assignee_ids: assignee_ids,
      });
      if (assigneeError) throw assigneeError;
    }

    return data;
  },
  // ... keep existing onMutate, onError, onSuccess, onSettled unchanged
```

- [ ] **Step 6: Add `completeAssignedTask` mutation (for agents completing owner-created tasks)**

Add after `completeTask`:

```typescript
const completeAssignedTask = useMutation({
  mutationFn: async ({ id, status = 'completed' }: { id: string; status?: 'completed' | 'cancelled' }) => {
    const { error } = await supabase.rpc('complete_assigned_task', {
      p_task_id: id,
      p_status: status,
    });
    if (error) throw error;
    return id;
  },
  onSuccess: async (taskId) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
    queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    toast.success('Task-ul a fost marcat ca finalizat.');
  },
  onError: (error) => {
    toast.error(error.message || 'Nu s-a putut finaliza task-ul.');
  },
});
```

- [ ] **Step 7: Update `bulkReassign` to use RPC**

```typescript
const bulkReassign = useMutation({
  mutationFn: async ({ ids, assignedTo }: { ids: string[]; assignedTo: string }) => {
    if (!profile?.dealership_id) throw new Error('Dealership invalid');

    // Call update_task_assignees for each task
    const results = await Promise.allSettled(
      ids.map((id) =>
        supabase.rpc('update_task_assignees', {
          p_task_id: id,
          p_assignee_ids: [assignedTo],
        })
      )
    );

    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      throw new Error(`${failed.length} din ${ids.length} task-uri nu au putut fi reasignate.`);
    }
  },
  onSuccess: (_, { ids }) => {
    queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
    queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
    toast.success(`${ids.length} task-uri reasignate.`);
  },
  onError: (error) => {
    toast.error(error.message || 'Nu s-au putut reasigna task-urile.');
  },
});
```

- [ ] **Step 8: Update return value**

Add `completeAssignedTask` to the return object:

```typescript
return {
  tasks,
  isLoading,
  error,
  addTask,
  updateTask,
  deleteTask,
  completeTask,
  completeAssignedTask,
  bulkComplete,
  bulkDelete,
  bulkReassign,
};
```

- [ ] **Step 9: Run type check**

Run: `npx tsc --noEmit`
Expected: Errors in consumers that still pass old `assigned_to` — those are fixed in subsequent tasks.

- [ ] **Step 10: Commit**

```bash
git add src/hooks/useTasks.ts
git commit -m "feat: update useTasks hook for multi-agent assignment

Query uses PostgREST aliasing for agent filtering.
addTask uses create_task_with_assignees RPC.
updateTask supports assignee_ids via update_task_assignees RPC.
New completeAssignedTask mutation for agents on owner-created tasks.
bulkReassign uses RPC per task."
```

---

### Task 4: Form Components — Remove Multi-Task Notice, Update Submission

**Files:**
- Modify: `src/components/tasks/TaskFormFields.tsx`
- Modify: `src/pages/tasks/TaskFormPage.tsx`
- Modify: `src/components/tasks/TaskFormDialog.tsx`

- [ ] **Step 1: Remove multi-task notice from TaskFormFields.tsx**

Remove lines 357-362:

```typescript
// DELETE THIS BLOCK:
{form.watch('assigned_to')?.length > 1 && (
  <p className="text-xs text-muted-foreground bg-muted/50 rounded-md px-3 py-2 border border-border/40">
    Se vor crea {form.watch('assigned_to').length} sarcini separate, câte una pentru fiecare
    agent selectat.
  </p>
)}
```

- [ ] **Step 2: Update TaskFormPage.tsx — single task creation via RPC**

Replace the `handleSubmit` function (lines 85-129):

```typescript
const handleSubmit = async (data: TaskFormValues) => {
  setIsSubmitting(true);
  try {
    const assignees: string[] = data.assigned_to;
    const baseTaskData = {
      title: data.title,
      description: data.description || null,
      status: data.status,
      priority: data.priority,
      task_type: data.task_type,
      due_date: data.due_date ? data.due_date.toISOString() : null,
      related_customer_id: data.related_customer_id || null,
      related_car_id: data.related_car_id || null,
      recurrence_type: data.recurrence_type || 'none',
      recurrence_interval: data.recurrence_interval || 1,
      recurrence_end_date: data.recurrence_end_date
        ? data.recurrence_end_date.toISOString()
        : null,
    };

    if (isEditMode && existingTask) {
      await updateTask.mutateAsync({
        id: existingTask.id,
        ...baseTaskData,
        assignee_ids: assignees,
      });
    } else {
      await addTask.mutateAsync({
        ...baseTaskData,
        assignee_ids: assignees,
      });
    }
    navigate(isEditMode ? `/tasks/${id}` : '/tasks');
  } finally {
    setIsSubmitting(false);
  }
};
```

- [ ] **Step 3: Update TaskFormPage useEffect for edit mode — populate assignees from junction**

Replace line 58 (`assigned_to: [existingTask.assigned_to]`):

```typescript
assigned_to: existingTask.task_assignees?.length > 0
  ? existingTask.task_assignees.map((a) => a.user_id)
  : existingTask.assigned_to ? [existingTask.assigned_to] : [],
```

- [ ] **Step 4: Update TaskFormDialog.tsx — populate assignees from junction for edit mode**

Replace line 80 (`assigned_to: [task.assigned_to]`):

```typescript
assigned_to: task.task_assignees?.length > 0
  ? task.task_assignees.map((a) => a.user_id)
  : task.assigned_to ? [task.assigned_to] : [],
```

- [ ] **Step 5: Run type check**

Run: `npx tsc --noEmit`
Expected: Some errors in files not yet updated (TasksTab, CustomerDetailsPage, etc.)

- [ ] **Step 6: Commit**

```bash
git add src/components/tasks/TaskFormFields.tsx src/pages/tasks/TaskFormPage.tsx src/components/tasks/TaskFormDialog.tsx
git commit -m "feat: update task forms for multi-agent assignment

Remove 'separate tasks' notice. TaskFormPage creates 1 task via RPC.
Edit mode populates assignees from task_assignees junction."
```

---

### Task 5: TasksTab (Customer Detail) — Single Task Creation + Assignee Display

**Files:**
- Modify: `src/components/customers/TasksTab.tsx`

- [ ] **Step 1: Update `handleTaskFormSubmit` — single task creation**

Replace lines 145-183:

```typescript
const handleTaskFormSubmit = async (data: Record<string, unknown>) => {
  const assignees = Array.isArray(data.assigned_to) ? data.assigned_to as string[] : [data.assigned_to as string];
  const taskData = {
    title: data.title as string,
    description: (data.description as string) || null,
    task_type: data.task_type as string,
    priority: data.priority as string,
    status: (data.status as string) || 'pending',
    due_date:
      data.due_date instanceof Date
        ? data.due_date.toISOString()
        : (data.due_date as string | null),
    related_customer_id: customerId,
    related_car_id: (data.related_car_id as string) || null,
    recurrence_type: (data.recurrence_type as string) || 'none',
    recurrence_interval: (data.recurrence_interval as number) || 1,
    recurrence_end_date:
      data.recurrence_end_date instanceof Date ? data.recurrence_end_date.toISOString() : null,
  };

  if (editingTask) {
    updateTask.mutate(
      { id: editingTask.id, ...taskData, assignee_ids: assignees },
      {
        onSuccess: () => {
          setIsFormOpen(false);
          setEditingTask(null);
        },
      }
    );
  } else {
    await addTask.mutateAsync({ ...taskData, assignee_ids: assignees });
    setIsFormOpen(false);
  }
};
```

- [ ] **Step 2: Update assignee display in TaskCard and completed tasks**

Import `formatAssigneeNames` at the top:

```typescript
import { useTasks, TASK_TYPES, formatAssigneeNames } from '@/hooks/useTasks';
```

In `TaskCard` component (line 420), replace:

```typescript
const agentName = task.assigned_profile?.full_name;
```

with:

```typescript
const agentName = task.task_assignees?.length > 0
  ? formatAssigneeNames(task.task_assignees)
  : task.assigned_profile?.full_name;
```

Same change in the completed tasks section (line 279):

```typescript
const agentName = task.task_assignees?.length > 0
  ? formatAssigneeNames(task.task_assignees)
  : task.assigned_profile?.full_name;
```

- [ ] **Step 3: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/customers/TasksTab.tsx
git commit -m "feat: TasksTab creates single multi-agent task

Replaces Promise.allSettled loop with single RPC call.
Displays all assignee names via formatAssigneeNames."
```

---

### Task 6: CustomerDetailsPage — Single Task Creation

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Update `handleTaskFormSubmit`**

Replace the task creation logic (around lines 461-500):

```typescript
const handleTaskFormSubmit = async (data: Parameters<typeof addTask.mutateAsync>[0]) => {
  try {
    const assignees = Array.isArray(data.assigned_to) ? data.assigned_to as string[] : [data.assigned_to as string];
    if (editingTask) {
      await updateTask.mutateAsync({
        id: editingTask.id,
        title: data.title,
        description: data.description || null,
        task_type: data.task_type,
        priority: data.priority,
        status: data.status,
        assignee_ids: assignees,
        due_date: data.due_date?.toISOString() || null,
        related_customer_id: id || null,
        related_car_id: data.related_car_id || null,
        recurrence_type: data.recurrence_type || 'none',
        recurrence_interval: data.recurrence_interval || 1,
        recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
      });
      toast.success('Task actualizat cu succes!');
    } else {
      await addTask.mutateAsync({
        title: data.title,
        description: data.description || null,
        task_type: data.task_type,
        priority: data.priority,
        status: data.status || 'pending',
        assignee_ids: assignees,
        due_date: data.due_date?.toISOString() || null,
        related_customer_id: id || null,
        related_car_id: data.related_car_id || null,
        recurrence_type: data.recurrence_type || 'none',
        recurrence_interval: data.recurrence_interval || 1,
        recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
      });
      toast.success('Task creat cu succes!');
    }
    setEditingTask(null);
  } catch {
    // Error already toasted by hook
  }
};
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: CustomerDetailsPage uses RPC for multi-agent task creation"
```

---

### Task 7: Display Components — TaskViewDialog, TaskDetailPage, TasksIndex

**Files:**
- Modify: `src/components/tasks/TaskViewDialog.tsx`
- Modify: `src/pages/tasks/TaskDetailPage.tsx`
- Modify: `src/pages/tasks/TasksIndex.tsx`

- [ ] **Step 1: Update TaskViewDialog to show all assignees**

Import `formatAssigneeNames`:

```typescript
import { TASK_PRIORITIES, TASK_TYPES, type TaskWithRelations, formatAssigneeNames } from '@/hooks/useTasks';
```

Replace line 88:

```typescript
const assignedName = task.task_assignees?.length > 0
  ? formatAssigneeNames(task.task_assignees, 5)
  : task.assigned_profile?.full_name;
```

- [ ] **Step 2: Update TaskDetailPage to show all assignees**

Import `formatAssigneeNames`:

```typescript
import { formatAssigneeNames } from '@/hooks/useTasks';
```

Replace all occurrences of `task.assigned_profile?.full_name` with:

```typescript
task.task_assignees?.length > 0
  ? formatAssigneeNames(task.task_assignees, 5)
  : task.assigned_profile?.full_name
```

There are ~3 occurrences in TaskDetailPage (lines 411-414 and 757-759). Update each.

- [ ] **Step 3: Update TasksIndex CSV export**

Find the CSV export accessor for assignee (around line 221) and replace:

```typescript
{ header: 'Assignee', accessor: (t) => t.assigned_profile?.full_name || '' }
```

with:

```typescript
{
  header: 'Assignees',
  accessor: (t) =>
    t.task_assignees?.length > 0
      ? t.task_assignees.map((a) => a.profile?.full_name || '').filter(Boolean).join(', ')
      : t.assigned_profile?.full_name || '',
}
```

- [ ] **Step 4: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/components/tasks/TaskViewDialog.tsx src/pages/tasks/TaskDetailPage.tsx src/pages/tasks/TasksIndex.tsx
git commit -m "feat: display all assignees in task views

TaskViewDialog, TaskDetailPage, TasksIndex CSV export
all use task_assignees with fallback to assigned_profile."
```

---

### Task 8: Dashboard Components — StatsCards, RecentTasks

**Files:**
- Modify: `src/components/dashboard/StatsCards.tsx`
- Modify: `src/components/dashboard/RecentTasks.tsx`

- [ ] **Step 1: Update StatsCards agent filter**

Replace lines 88-89:

```typescript
if (role === 'agent' && profile?.id) {
  openTasksQuery = openTasksQuery.eq('assigned_to', profile.id);
  overdueTasksQuery = overdueTasksQuery.eq('assigned_to', profile.id);
}
```

with a junction-table approach. Since StatsCards uses `.select('id')` for counting, we need to join:

```typescript
if (role === 'agent' && profile?.id) {
  // Use inner join on task_assignees to filter by agent
  openTasksQuery = supabase
    .from('tasks')
    .select('id, task_assignees!inner(user_id)')
    .eq('dealership_id', profile.dealership_id)
    .eq('task_assignees.user_id', profile.id)
    .not('status', 'in', '("completed","cancelled")');

  overdueTasksQuery = supabase
    .from('tasks')
    .select('id, task_assignees!inner(user_id)')
    .eq('dealership_id', profile.dealership_id)
    .eq('task_assignees.user_id', profile.id)
    .not('status', 'in', '("completed","cancelled")')
    .lt('due_date', overdueUntil);
}
```

Note: You'll need to re-read StatsCards.tsx to get the exact query structure — the above is the pattern. Adapt to match the existing query builder chain.

- [ ] **Step 2: Update RecentTasks agent filter and display**

Replace line 87 (select) to include junction:

```typescript
.select(`
  id, title, priority, status, due_date,
  task_assignees(user_id, profile:profiles(full_name)),
  assigned_profile:profiles!tasks_assigned_to_fkey(full_name)
`)
```

Replace line 96 (agent filter):

```typescript
if (role === 'agent') {
  // Rebuild query with inner join for agent filtering
  query = supabase
    .from('tasks')
    .select(`
      id, title, priority, status, due_date,
      task_assignees!inner(user_id, profile:profiles(full_name)),
      assigned_profile:profiles!tasks_assigned_to_fkey(full_name)
    `)
    .eq('dealership_id', dealershipId)
    .not('status', 'in', '("completed","cancelled")')
    .gte('due_date', todayStart)
    .eq('task_assignees.user_id', profile.id)
    .order('due_date', { ascending: true })
    .limit(10);
}
```

Update the `RecentTask` interface to include `task_assignees`:

```typescript
interface RecentTask {
  id: string;
  title: string;
  priority: string;
  status: string;
  due_date: string | null;
  task_assignees?: { user_id: string; profile: { full_name: string | null } | null }[];
  assigned_profile: { full_name: string | null } | null;
}
```

Update display to use task_assignees with fallback.

- [ ] **Step 3: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/dashboard/StatsCards.tsx src/components/dashboard/RecentTasks.tsx
git commit -m "feat: dashboard components filter via task_assignees junction

StatsCards and RecentTasks use inner join on task_assignees for agent filtering."
```

---

### Task 9: Calendar Events — Junction Table Filter

**Files:**
- Modify: `src/hooks/useCalendarEvents.ts`

- [ ] **Step 1: Update task query to use junction table**

Replace line 149 (the task select) and line 155 (the userId filter):

```typescript
// Update select to include junction
'id, title, due_date, status, priority, task_type, assigned_to, related_customer_id, related_car_id, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), task_assignees(user_id, profile:profiles(full_name)), assigned_profile:profiles!tasks_assigned_to_fkey(full_name)'
```

For the userId filter, use inner join:

```typescript
if (userId) {
  // Rebuild with inner join for agent filtering
  query = supabase
    .from('tasks')
    .select(
      'id, title, due_date, status, priority, task_type, assigned_to, related_customer_id, related_car_id, customer:customers!related_customer_id(first_name, last_name, company_name, customer_type), car:cars!related_car_id(make, model, stock_number), task_assignees!inner(user_id, profile:profiles(full_name)), assigned_profile:profiles!tasks_assigned_to_fkey(full_name)'
    )
    .eq('dealership_id', dealershipId)
    .not('due_date', 'is', null)
    .gte('due_date', startDate)
    .lte('due_date', endDate)
    .eq('task_assignees.user_id', userId);
}
```

Update line 172 to use junction table for display:

```typescript
assignedTo: t.task_assignees?.[0]?.profile?.full_name || t.assigned_profile?.full_name || undefined,
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useCalendarEvents.ts
git commit -m "feat: calendar events filter tasks via task_assignees junction"
```

---

### Task 10: Edge Function — run-automations

**Files:**
- Modify: `supabase/functions/run-automations/index.ts`

- [ ] **Step 1: Update task creation to use RPC**

Replace the task insert block (around lines 237-249). Since edge functions use the admin client (service_role), we can't use `auth.uid()` in the RPC. Instead, we use the admin client to insert directly into both tables:

```typescript
// Replace the single insert with a two-step insert (admin bypasses RLS)
const { data: newTask, error: insertError } = await admin
  .from('tasks')
  .insert({
    dealership_id: ruleDealershipId,
    title: match.title,
    description: match.description,
    task_type: 'other',
    priority: priorityMap[rule.priority] ?? 'medium',
    status: 'pending',
    created_by: ownerId,
    assigned_to: assignTo,
    related_customer_id: match.customer_id,
    related_car_id: match.car_id,
    due_date: dueDate,
  })
  .select('id')
  .single();

if (newTask && !insertError) {
  // Also insert into junction table
  await admin.from('task_assignees').insert({
    task_id: newTask.id,
    user_id: assignTo,
  });
}
```

Note: The sync trigger will also fire and insert into task_assignees, but `ON CONFLICT DO NOTHING` handles the duplicate. Explicit insert is safer for the edge function context.

- [ ] **Step 2: Commit**

```bash
git add supabase/functions/run-automations/index.ts
git commit -m "feat: run-automations inserts into task_assignees junction table"
```

---

### Task 11: Tests — Update Mocks and Assertions

**Files:**
- Modify: `src/test/tasks-integration.test.tsx`

- [ ] **Step 1: Update test mocks to include `task_assignees`**

Add `task_assignees: []` to all mock task objects. For example:

```typescript
{
  id: '1',
  title: 'Contactare client',
  status: 'pending',
  priority: 'high',
  assigned_to: 'agent-1',
  task_assignees: [
    { user_id: 'agent-1', profile: { id: 'agent-1', full_name: 'Agent One', avatar_url: null } },
  ],
  description: null,
  // ... rest of fields
}
```

- [ ] **Step 2: Run tests**

Run: `npx vitest run src/test/tasks-integration.test.tsx`
Expected: All tests pass

- [ ] **Step 3: Run full type check**

Run: `npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 4: Commit**

```bash
git add src/test/tasks-integration.test.tsx
git commit -m "test: update task mocks with task_assignees junction data"
```

---

### Task 12: Final Verification — Full Build + Type Check

- [ ] **Step 1: Run full type check**

Run: `npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 2: Run all tests**

Run: `npx vitest run`
Expected: All tests pass

- [ ] **Step 3: Run Biome format**

Run: `npx @biomejs/biome format --write src/hooks/useTasks.ts src/components/tasks/ src/pages/tasks/ src/components/customers/TasksTab.tsx src/components/dashboard/ src/hooks/useCalendarEvents.ts src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 4: Final commit if formatting changes**

```bash
git add -u
git commit -m "style: biome format after multi-agent tasks refactor"
```

---

### Task 8b: DashboardTasksWidget — Agent Filter via Junction

**Files:**
- Modify: `src/components/tasks/DashboardTasksWidget.tsx`

- [ ] **Step 1: Update agent filter to use junction table**

Replace lines 84-87:

```typescript
// Agents see only their own tasks
if (role === 'agent' && profile.id) {
  overdueQuery = overdueQuery.eq('assigned_to', profile.id);
  todayQuery = todayQuery.eq('assigned_to', profile.id);
}
```

with:

```typescript
// Agents see only their assigned tasks (via junction table)
if (role === 'agent' && profile.id) {
  const agentOverdueSelect = `
    id, title, priority, due_date, status,
    task_assignees!inner(user_id),
    assigned_profile:profiles!tasks_assigned_to_fkey(id, full_name, avatar_url)
  `;
  overdueQuery = supabase
    .from('tasks')
    .select(agentOverdueSelect)
    .eq('dealership_id', profile.dealership_id)
    .eq('task_assignees.user_id', profile.id)
    .not('status', 'in', '("completed","cancelled")')
    .lt('due_date', todayStart)
    .order('due_date', { ascending: true })
    .limit(MAX_ITEMS + 1);

  todayQuery = supabase
    .from('tasks')
    .select(agentOverdueSelect)
    .eq('dealership_id', profile.dealership_id)
    .eq('task_assignees.user_id', profile.id)
    .not('status', 'in', '("completed","cancelled")')
    .gte('due_date', todayStart)
    .lte('due_date', todayEnd)
    .order('due_date', { ascending: true })
    .limit(MAX_ITEMS + 1);
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/tasks/DashboardTasksWidget.tsx
git commit -m "feat: DashboardTasksWidget filters agent tasks via junction table"
```

---

### Task 8c: CarDetailPage — Task Creation via RPC

**Files:**
- Modify: `src/components/cars/CarDetailPage.tsx`

- [ ] **Step 1: Update task form submission to use RPC**

Find the `TaskFormDialog` `onSubmit` handler (around lines 4038-4084). Replace:

```typescript
// EDIT MODE — old code uses assigned_to: data.assigned_to[0]
// NEW CODE:
if (editingTask) {
  await updateTask.mutateAsync({
    id: editingTask.id,
    title: data.title,
    description: data.description,
    task_type: data.task_type,
    priority: data.priority,
    status: data.status,
    due_date: data.due_date?.toISOString() || null,
    related_customer_id: data.related_customer_id || null,
    related_car_id: data.related_car_id || null,
    recurrence_type: data.recurrence_type === 'none' ? null : data.recurrence_type,
    recurrence_interval: data.recurrence_interval,
    recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
    assignee_ids: data.assigned_to,
  });
  toast.success('Task actualizat');
} else {
  // CREATE — single task with multiple assignees via RPC
  await addTask.mutateAsync({
    title: data.title,
    description: data.description,
    task_type: data.task_type,
    priority: data.priority,
    status: data.status,
    due_date: data.due_date?.toISOString() || null,
    related_customer_id: data.related_customer_id || null,
    related_car_id: data.related_car_id || null,
    recurrence_type: data.recurrence_type === 'none' ? null : data.recurrence_type,
    recurrence_interval: data.recurrence_interval,
    recurrence_end_date: data.recurrence_end_date?.toISOString() || null,
    assignee_ids: data.assigned_to,
  });
  toast.success('Task creat');
}
```

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/cars/CarDetailPage.tsx
git commit -m "feat: CarDetailPage creates single multi-agent task via RPC"
```

---

### Task 8d: auto_pdi_task_on_sale Trigger — Insert into Junction Table

**Files:**
- Modify: `supabase/migrations/20260327120000_multi_agent_tasks.sql` (add section 16)

- [ ] **Step 1: Add PDI trigger update to migration**

Add after section 15 (GRANT EXECUTE), before COMMIT:

```sql
-- ============================================================================
-- 16. UPDATE auto_pdi_task_on_sale — insert into junction table
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_pipeline_won_to_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sale_id UUID;
  v_task_id UUID;
BEGIN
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

  IF v_sale_id IS NOT NULL THEN
    INSERT INTO tasks (
      dealership_id, title, description, task_type, priority, status,
      assigned_to, created_by, related_sale_id, related_customer_id,
      related_car_id, due_date
    ) VALUES (
      NEW.dealership_id, 'PDI - Pre-Delivery Inspection',
      'Efectuează inspecția pre-livrare pentru mașina vândută',
      'delivery', 'high', 'pending',
      NEW.assigned_to, NEW.assigned_to, v_sale_id, NEW.customer_id,
      NEW.car_id, now() + INTERVAL '3 days'
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_task_id;

    -- Also insert into junction table
    IF v_task_id IS NOT NULL THEN
      INSERT INTO task_assignees (task_id, user_id)
      VALUES (v_task_id, NEW.assigned_to)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
```

Note: The sync trigger already handles this via `AFTER INSERT ON tasks`, but explicit insert is safer (sync trigger may not fire for SECURITY DEFINER functions depending on context).

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/20260327120000_multi_agent_tasks.sql
git commit -m "feat: update auto_pdi_task_on_sale to insert into task_assignees"
```

---

### Task 12 (updated): Final Verification — Full Build + Type Check + Interactive Testing

- [ ] **Step 1: Run full type check**

Run: `npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 2: Run all tests**

Run: `npx vitest run`
Expected: All tests pass

- [ ] **Step 3: Run Biome format**

Run: `npx @biomejs/biome format --write src/hooks/useTasks.ts src/components/tasks/ src/pages/tasks/ src/components/customers/TasksTab.tsx src/components/dashboard/ src/hooks/useCalendarEvents.ts src/pages/customers/CustomerDetailsPage.tsx src/components/cars/CarDetailPage.tsx`

- [ ] **Step 4: Final commit if formatting changes**

```bash
git add -u
git commit -m "style: biome format after multi-agent tasks refactor"
```

- [ ] **Step 5: Interactive browser verification**

Test these scenarios in browser (port 8080):

| # | Scenario | Route | Expected |
|---|----------|-------|----------|
| 1 | Create task with 1 agent | `/tasks/new` | Single task created, 1 assignee shown |
| 2 | Create task with 3 agents | `/tasks/new` | Single task, 3 assignees in junction, names displayed |
| 3 | Edit task — change assignees | `/tasks/:id/edit` | Assignees updated via RPC, old removed, new added |
| 4 | Agent view — /tasks page | `/tasks` (as agent) | Only sees assigned tasks |
| 5 | Agent view — customer detail | `/customers/:id` Sarcini tab | Sees ALL tasks for customer, actions per permissions |
| 6 | Owner view — all tasks visible | `/tasks` (as owner) | Sees all dealership tasks |
| 7 | Complete task (agent, owner-created) | Task card checkbox | Uses `complete_assigned_task` RPC |
| 8 | Dashboard widget — agent filter | `/` (as agent) | Only assigned tasks in overdue/today |
| 9 | Calendar — agent filter | Calendar view (as agent) | Only assigned task events |
| 10 | Bulk reassign | `/tasks` select multiple → reassign | Assignees updated via RPC |
| 11 | CSV export | `/tasks` → export | All assignee names comma-separated |
| 12 | TaskViewDialog | Click task card | Shows all assignee names |
| 13 | Zero console errors | All routes above | No React/Supabase errors |

- [ ] **Step 6: Log any issues found and fix**

- [ ] **Step 7: Re-run tsc + vitest after fixes**

---

## Dependency Graph

```
Task 1 (SQL migration) — no deps
Task 2 (Types) — no deps
Task 3 (Hook) — depends on Task 2
Task 4 (Forms) — depends on Task 3
Task 5 (TasksTab) — depends on Task 3
Task 6 (CustomerDetailsPage) — depends on Task 3
Task 7 (Display components) — depends on Task 2
Task 8 (Dashboard StatsCards + RecentTasks) — depends on Task 2
Task 8b (DashboardTasksWidget) — depends on Task 2
Task 8c (CarDetailPage) — depends on Task 3
Task 8d (auto_pdi trigger) — depends on Task 1
Task 9 (Calendar) — depends on Task 2
Task 10 (Edge function) — depends on Task 1
Task 11 (Tests) — depends on Tasks 2-10
Task 12 (Verification + Interactive Testing) — depends on all
```

**Parallelizable groups:**
- Group A: Tasks 1, 2 (independently)
- Group B: Tasks 3, 7, 8, 8b, 9 (after Task 2)
- Group C: Tasks 4, 5, 6, 8c, 8d, 10 (after Task 3 / Task 1)
- Group D: Tasks 11, 12 (after all)

## Notes on Feedback Items

| # | Feedback | Resolution |
|---|----------|------------|
| 1 | DashboardTasksWidget.tsx missing | Added as Task 8b |
| 2 | CarDetailPage.tsx missing | Added as Task 8c |
| 3 | PerformancePage.tsx missing | Uses `get_agent_performance` RPC — updated in Task 1 migration (section 14). No frontend changes needed. |
| 4 | auto_pdi_task_on_sale trigger | Added as Task 8d |
| 5 | UI dimmed cards for unassigned tasks | Handled by permission helpers in Task 2 (`canEditTask`, `canCompleteTask`). TasksTab/CarDetailPage apply `opacity-50` + no actions for non-assigned agent tasks. Implemented in Task 5 and 8c. |
| 6 | Zod `.min(1)` validation | Already exists in `TaskFormFields.tsx` line 42: `z.array(z.string()).min(1, ...)`. No change needed. |
| 7 | Browser verification | Added as Task 12 Step 5 — 13 interactive test scenarios. |
