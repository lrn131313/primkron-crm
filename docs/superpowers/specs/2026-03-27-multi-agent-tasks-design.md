# Multi-Agent Task Assignment

## Overview
Replace single-agent task assignment (`tasks.assigned_to` UUID column) with a junction table (`task_assignees`) that allows multiple agents per task.

## Review Consensus (5 reviewers: Gemini, DeepSeek, Codex, Qwen, Perplexity)
All 5 reviewers agreed on junction table approach. Critical findings addressed below.

## Architecture

### Database Changes

**New table: `task_assignees`**
```sql
CREATE TABLE task_assignees (
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (task_id, user_id)
);

CREATE INDEX idx_task_assignees_user_id ON task_assignees(user_id);
```

FK targets `public.profiles(id)` (NOT `auth.users`) — required for Supabase PostgREST auto-join.

**RPC for atomic task creation (addresses orphaned task risk):**
```sql
CREATE OR REPLACE FUNCTION create_task_with_assignees(
  task_payload JSONB,
  assignee_ids UUID[]
) RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  new_task_id UUID;
BEGIN
  INSERT INTO tasks (
    title, description, task_type, priority, status,
    due_date, related_customer_id, related_car_id,
    dealership_id, created_by,
    recurrence_type, recurrence_interval, recurrence_end_date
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
    COALESCE(task_payload->>'recurrence_type', 'none'),
    COALESCE((task_payload->>'recurrence_interval')::int, 1),
    (task_payload->>'recurrence_end_date')::timestamptz
  ) RETURNING id INTO new_task_id;

  INSERT INTO task_assignees (task_id, user_id)
  SELECT new_task_id, unnest(assignee_ids);

  RETURN new_task_id;
END;
$$;
```

**RPC for atomic assignee update (diff-based, not delete+re-insert):**
```sql
CREATE OR REPLACE FUNCTION update_task_assignees(
  p_task_id UUID,
  p_assignee_ids UUID[]
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  -- Remove assignees no longer in the list
  DELETE FROM task_assignees
  WHERE task_id = p_task_id
  AND user_id != ALL(p_assignee_ids);

  -- Add new assignees not yet in the list
  INSERT INTO task_assignees (task_id, user_id)
  SELECT p_task_id, unnest(p_assignee_ids)
  ON CONFLICT (task_id, user_id) DO NOTHING;
END;
$$;
```

**Migration steps:**
1. Create `task_assignees` table with RLS enabled
2. Create RPC functions (atomic create + atomic update assignees)
3. Populate from existing data: `INSERT INTO task_assignees(task_id, user_id) SELECT id, assigned_to FROM tasks WHERE assigned_to IS NOT NULL`
4. Add RLS policies on `task_assignees`
5. Update tasks RLS UPDATE policy
6. Update all DB triggers that reference `assigned_to`
7. Add temporary sync trigger: `AFTER INSERT OR UPDATE OF assigned_to ON tasks` → auto-inserts into `task_assignees` (for old clients during transition)
8. Keep `assigned_to` column as nullable during transition
9. Follow-up migration: drop `assigned_to`, drop sync trigger, drop old FK

**RLS on `task_assignees`:**
```sql
ALTER TABLE task_assignees ENABLE ROW LEVEL SECURITY;

-- SELECT: users see assignees for tasks in their dealership
CREATE POLICY "Users see task assignees in own dealership"
ON task_assignees FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM tasks
    WHERE tasks.id = task_assignees.task_id
    AND tasks.dealership_id = public.get_user_dealership_id(auth.uid())
  )
);

-- INSERT: only task creator or owner can add assignees
-- Also validates target user is in the same dealership
CREATE POLICY "Task creator and owner manage assignees"
ON task_assignees FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM tasks
    WHERE tasks.id = task_assignees.task_id
    AND tasks.dealership_id = public.get_user_dealership_id(auth.uid())
    AND (tasks.created_by = auth.uid() OR public.is_dealership_owner(auth.uid()))
  )
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = task_assignees.user_id
    AND profiles.dealership_id = public.get_user_dealership_id(auth.uid())
  )
);

-- DELETE: task creator or owner can remove assignees
-- Agent self-removal NOT allowed (prevents task responsibility evasion)
CREATE POLICY "Task creator and owner remove assignees"
ON task_assignees FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM tasks
    WHERE tasks.id = task_assignees.task_id
    AND tasks.dealership_id = public.get_user_dealership_id(auth.uid())
    AND (tasks.created_by = auth.uid() OR public.is_dealership_owner(auth.uid()))
  )
);
```

**Tasks RLS UPDATE policy — enforces edit permissions:**
```sql
DROP POLICY "Users update own tasks" ON tasks;

-- Owner: can update any task
-- Agent: can update tasks they CREATED
-- Agent assigned to owner-created task: can ONLY update status (complete/cancel)
-- This is enforced via separate RPC for status-only updates

CREATE POLICY "Users update own tasks" ON tasks FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND (
    created_by = auth.uid()
    OR public.is_dealership_owner(auth.uid())
  )
);

-- Separate RPC for agents to complete/cancel owner-assigned tasks
CREATE OR REPLACE FUNCTION complete_assigned_task(
  p_task_id UUID,
  p_status TEXT DEFAULT 'completed'
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$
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
```

**Dedup index `idx_tasks_dedup_pending`:** No changes needed — still valid.

### Supabase Query Pattern

**Fetching tasks with ALL assignees (using PostgREST aliasing):**
```typescript
// For agent view: filter parent rows by assignment, but return ALL assignees
const { data } = await supabase
  .from('tasks')
  .select(`
    *,
    task_assignees(
      user_id,
      profile:profiles(id, full_name, avatar_url)
    ),
    my_assignment:task_assignees!inner(user_id),
    creator:profiles!tasks_created_by_fkey(id, full_name),
    customer:customers(id, first_name, last_name, company_name, customer_type),
    car:cars(id, make, model, stock_number)
  `)
  .eq('my_assignment.user_id', profile.id)
```

The `my_assignment:task_assignees!inner(user_id)` alias uses `!inner` to filter parent rows (only tasks where agent is assigned), while `task_assignees(...)` returns ALL assignees for each matched task.

**For owner view (no agent filter):**
```typescript
const { data } = await supabase
  .from('tasks')
  .select(`
    *,
    task_assignees(
      user_id,
      profile:profiles(id, full_name, avatar_url)
    ),
    creator:profiles!tasks_created_by_fkey(id, full_name),
    customer:customers(id, first_name, last_name, company_name, customer_type),
    car:cars(id, make, model, stock_number)
  `)
```

**For customer/car detail pages (agent sees all tasks for context):**
Same as owner view — no agent filter. Visibility is at dealership level (RLS handles it). Edit permissions enforced in frontend.

### Type Changes

```typescript
interface TaskAssignee {
  user_id: string;
  profile: { id: string; full_name: string; avatar_url: string | null } | null;
}

interface TaskWithRelations {
  // assigned_to — REMOVED
  // assigned_profile — REMOVED
  task_assignees: TaskAssignee[];
  creator: { id: string; full_name: string } | null;
  customer: { ... } | null;
  car: { ... } | null;
}
```

### Hook Changes (`useTasks.ts`)

1. **Query:** Use aliasing pattern (owner vs agent views)
2. **Agent filter on /tasks page:** `!inner` alias on `my_assignment`
3. **Agent filter on customer/car pages:** No filter — show all tasks, check edit perms in UI
4. **addTask:** Call RPC `create_task_with_assignees(payload, assigneeIds)` — atomic
5. **updateTask:** Call RPC `update_task_assignees(taskId, newAssigneeIds)` — diff-based
6. **completeTask (by agent on owner-created task):** Call RPC `complete_assigned_task(taskId)`
7. **completeTask (by owner or task creator):** Direct UPDATE as before
8. **deleteTask:** No change — CASCADE handles cleanup
9. **bulkReassign:** Call `update_task_assignees` per task

### Edit Permission Rules

| Who | Can complete? | Can edit (title, desc, date, priority)? | Can delete? |
|-----|--------------|----------------------------------------|-------------|
| Owner | YES | YES | YES |
| Agent (created the task) | YES | YES | YES |
| Agent (assigned, created by another agent) | YES | YES | NO (only creator deletes) |
| Agent (assigned, created by owner) | YES (via RPC) | NO | NO |
| Agent (not assigned, sees on client/car page) | NO | NO | NO |

**Frontend enforcement:**
- Owner → always show all actions
- Agent + `created_by === profile.id` → show all actions
- Agent + assigned + `created_by` is another agent → show complete + edit, hide delete
- Agent + assigned + `created_by` is owner → show ONLY complete checkbox, hide edit/delete
- Agent + not assigned (client/car page context) → show dimmed card, no actions

**Backend enforcement:** RLS + RPC functions

### Visibility Rules

| Context | Owner | Agent |
|---------|-------|-------|
| Customer → Sarcini tab | All tasks for customer | All tasks for customer (view all, actions per rules above) |
| Car → Sarcini tab | All tasks for car | All tasks for car (view all, actions per rules above) |
| /tasks page | All tasks | Only tasks where assigned |
| On any visible task | All assignee names | All assignee names (sees who participates) |

### Display Changes

**Agent names on task card:**
- 1 agent: "DSADA Owner"
- 2 agents: "DSADA Owner, Ana Marin"
- 3+ agents: "DSADA Owner, Ana Marin +1"

**Non-assigned tasks on client/car pages (agent view):**
- Card with `opacity-50`, no hover actions, click opens view-only dialog

### DB Triggers to Update

| Trigger/Function | Change |
|-----------------|--------|
| `task_notification_triggers` | Query `task_assignees` for recipients, notify ALL assignees |
| `task_history` | Track `task_assignees` changes via separate trigger on junction table |
| `recurring_tasks` | Copy `task_assignees` rows to new recurring instance |
| `notifications_overdue` | Query `task_assignees` for overdue recipients |
| `auto_pdi_task_on_sale` | Use `create_task_with_assignees` RPC |
| `gamification` | JOIN `task_assignees` for scoring (task counts for all assigned agents) |
| `run-automations` edge fn | Use `create_task_with_assignees` RPC |
| `subscription_gating_rls` | Use `EXISTS` on `task_assignees` |
| **Temporary sync trigger** | `AFTER INSERT/UPDATE OF assigned_to ON tasks` → auto-insert into `task_assignees` (transition period only) |

### Edge Cases

- **Zero assignees:** Prevented by RPC validation + Zod `.min(1)`. If created via automation without assignees, only owner sees it.
- **Agent self-removal:** NOT allowed (RLS blocks it). Only creator/owner can modify assignees.
- **Last assignee removal by owner:** Allowed — task becomes owner-only visible.
- **Gamification scoring:** Shared tasks count for ALL assigned agents (no double-count issue since each agent's contribution is independent).
- **Bulk reassign:** Replaces all assignees with new selection via `update_task_assignees` RPC.

### Migration Safety

1. Single migration file (PostgreSQL DDL is transactional — full rollback on any error)
2. Create table → populate data → add RLS → create RPCs → update triggers
3. Temporary sync trigger for old clients during transition
4. Keep `assigned_to` nullable during transition
5. Follow-up migration after verification: drop column + sync trigger

## Files to Modify (Complete — 19 files)

| Action | File | Change |
|--------|------|--------|
| CREATE | `supabase/migrations/YYYYMMDD_multi_agent_tasks.sql` | Junction table, RPCs, data migration, RLS, trigger updates |
| MODIFY | `src/integrations/supabase/types.ts` | Add `task_assignees` type, update `TaskWithRelations` |
| MODIFY | `src/hooks/useTasks.ts` | Query with aliasing, RPC calls, edit permission checks |
| MODIFY | `src/components/customers/TasksTab.tsx` | Assignee display, edit permission per rules |
| MODIFY | `src/components/tasks/TaskFormFields.tsx` | Remove multi-task notice |
| MODIFY | `src/components/tasks/TaskFormDialog.tsx` | Submit via RPC |
| MODIFY | `src/components/tasks/TaskViewDialog.tsx` | Show all assignees |
| MODIFY | `src/pages/customers/CustomerDetailsPage.tsx` | Update handleTaskFormSubmit |
| MODIFY | `src/pages/tasks/TasksIndex.tsx` | Agent filter via aliasing |
| MODIFY | `src/pages/tasks/TaskFormPage.tsx` | Create 1 task via RPC (was N tasks) |
| MODIFY | `src/pages/tasks/TaskDetailPage.tsx` | Show all assignees, edit permissions |
| MODIFY | `src/pages/cars/CarDetailPage.tsx` | Update task creation |
| MODIFY | `src/components/dashboard/StatsCards.tsx` | Agent filter via junction |
| MODIFY | `src/components/dashboard/DashboardTasksWidget.tsx` | Agent filter + display |
| MODIFY | `src/components/dashboard/RecentTasks.tsx` | Agent filter + display |
| MODIFY | `src/hooks/useCalendarEvents.ts` | Update assignee query |
| MODIFY | `src/pages/PerformancePage.tsx` | Agent reports via junction |
| MODIFY | `src/test/tasks-integration.test.tsx` | Update mocks and assertions |
| MODIFY | `supabase/functions/run-automations/index.ts` | Use RPC for task creation |

**Out of scope:** `sales_pipeline.assigned_to` (separate, unrelated)
