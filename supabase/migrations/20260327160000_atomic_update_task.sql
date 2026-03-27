-- ============================================================================
-- ATOMIC UPDATE: task fields + assignees in one transaction
-- Addresses review finding: updateTask was non-atomic (2 separate calls)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.update_task_with_assignees(
  p_task_id UUID,
  p_updates JSONB,
  p_assignee_ids UUID[] DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
BEGIN
  -- Verify caller can update this task (same logic as RLS UPDATE policy)
  SELECT dealership_id INTO v_dealership_id
  FROM tasks
  WHERE id = p_task_id
    AND dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
    AND (created_by = auth.uid() OR is_dealership_owner(auth.uid()));

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized to update this task';
  END IF;

  -- Update task fields from JSONB (only non-null keys)
  UPDATE tasks SET
    title = COALESCE(p_updates->>'title', title),
    description = CASE WHEN p_updates ? 'description' THEN p_updates->>'description' ELSE description END,
    task_type = COALESCE(p_updates->>'task_type', task_type),
    priority = COALESCE(p_updates->>'priority', priority),
    status = COALESCE(p_updates->>'status', status),
    due_date = CASE WHEN p_updates ? 'due_date' THEN (p_updates->>'due_date')::timestamptz ELSE due_date END,
    related_customer_id = CASE WHEN p_updates ? 'related_customer_id' THEN (p_updates->>'related_customer_id')::uuid ELSE related_customer_id END,
    related_car_id = CASE WHEN p_updates ? 'related_car_id' THEN (p_updates->>'related_car_id')::uuid ELSE related_car_id END,
    recurrence_type = COALESCE(p_updates->>'recurrence_type', recurrence_type),
    recurrence_interval = CASE WHEN p_updates ? 'recurrence_interval' THEN (p_updates->>'recurrence_interval')::int ELSE recurrence_interval END,
    recurrence_end_date = CASE WHEN p_updates ? 'recurrence_end_date' THEN (p_updates->>'recurrence_end_date')::timestamptz ELSE recurrence_end_date END,
    completed_at = CASE
      WHEN p_updates->>'status' = 'completed' THEN COALESCE(completed_at, NOW())
      WHEN p_updates->>'status' IS NOT NULL AND p_updates->>'status' != 'completed' THEN NULL
      ELSE completed_at
    END,
    updated_at = NOW()
  WHERE id = p_task_id;

  -- Update assignees if provided
  IF p_assignee_ids IS NOT NULL THEN
    IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
      RAISE EXCEPTION 'At least one assignee is required';
    END IF;

    -- Remove old assignees
    DELETE FROM task_assignees
    WHERE task_id = p_task_id
      AND user_id != ALL(p_assignee_ids);

    -- Add new assignees
    INSERT INTO task_assignees (task_id, user_id)
    SELECT p_task_id, unnest(p_assignee_ids)
    ON CONFLICT (task_id, user_id) DO NOTHING;

    -- Keep assigned_to in sync (transition period)
    UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
  END IF;

  RETURN p_task_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_task_with_assignees(UUID, JSONB, UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_task_with_assignees(UUID, JSONB, UUID[]) TO authenticated;
