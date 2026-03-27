-- ============================================================================
-- Bulk reassign tasks — single RPC instead of N calls
-- ============================================================================

CREATE OR REPLACE FUNCTION public.bulk_update_task_assignees(
  p_task_ids UUID[],
  p_assignee_ids UUID[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task_id UUID;
  v_caller_id UUID := auth.uid();
  v_dealership_id UUID;
BEGIN
  -- Validate inputs
  IF array_length(p_task_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'No task IDs provided';
  END IF;
  IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Process each task in a single transaction
  FOREACH v_task_id IN ARRAY p_task_ids LOOP
    -- Lock and verify each task
    SELECT dealership_id INTO v_dealership_id
    FROM tasks WHERE id = v_task_id FOR UPDATE;

    IF v_dealership_id IS NULL THEN
      CONTINUE; -- skip missing tasks
    END IF;

    -- Verify caller belongs to same dealership AND is creator or owner
    IF NOT EXISTS (
      SELECT 1 FROM profiles WHERE id = v_caller_id AND dealership_id = v_dealership_id
    ) THEN
      CONTINUE; -- skip unauthorized
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM tasks t
      WHERE t.id = v_task_id
        AND (t.created_by = v_caller_id OR is_dealership_owner(v_caller_id))
    ) THEN
      CONTINUE; -- skip unauthorized
    END IF;

    -- Remove old assignees
    DELETE FROM task_assignees
    WHERE task_id = v_task_id
      AND user_id <> ALL(p_assignee_ids);

    -- Add new assignees
    INSERT INTO task_assignees (task_id, user_id)
    SELECT v_task_id, unnest(p_assignee_ids)
    ON CONFLICT (task_id, user_id) DO NOTHING;

    -- Sync assigned_to column
    UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = v_task_id;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.bulk_update_task_assignees(UUID[], UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bulk_update_task_assignees(UUID[], UUID[]) TO authenticated;
