-- Plan tier gating — RPC guards hotfix (review-all findings 2026-05-26).
--
-- Four functions from 20260520130000_plan_gating_rpc_guards.sql had the
-- gate placed on the TARGET ROW's dealership (task, channel, message)
-- rather than the CALLER's dealership. Two reviewers flagged this as a
-- defense-in-depth gap: a basic-plan caller passing a task/channel UUID
-- belonging to another (premium/enterprise) dealership would observe
-- different errors depending on whether the target's dealership had
-- the gated module, leaking cross-tenant subscription state.
--
-- This migration moves the gate to the CALLER's dealership and adds an
-- explicit `is_saas_admin(auth.uid())` bypass so platform admins still
-- operate cross-tenant. The rest of each function (target-row lookups,
-- authorization checks, mutation) is preserved verbatim from the
-- Slice 6 migration.
--
-- Affected:
--   * complete_assigned_task   (module.tasks)
--   * update_task_assignees    (module.tasks)
--   * mark_channel_read        (module.messages)
--   * delete_team_message      (module.messages — adds NULL-check + saas_admin
--                               bypass so users without a profile get a clear
--                               "no dealership" error, not a misleading
--                               feature_not_in_plan.)
--
-- Reviewers: Codex CLI (3 findings) + Gemini 3.1-pro-preview (1 finding).
-- See /review-all dispatch 2026-05-26.
--
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 6)

-- ── complete_assigned_task ──
CREATE OR REPLACE FUNCTION public.complete_assigned_task(p_task_id uuid, p_status text DEFAULT 'completed'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_caller_id         UUID := auth.uid();
  v_caller_dealership UUID;
  v_dealership_id     UUID;
BEGIN
  IF p_status NOT IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid status: must be completed or cancelled';
  END IF;

  -- Plan tier gate on CALLER's dealership (skip for saas_admin).
  -- Defense-in-depth — see hotfix header.
  IF NOT public.is_saas_admin(v_caller_id) THEN
    SELECT dealership_id INTO v_caller_dealership
    FROM public.profiles WHERE id = v_caller_id;
    IF v_caller_dealership IS NULL
       OR NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.tasks')) THEN
      RAISE EXCEPTION 'feature_not_in_plan'
        USING ERRCODE = '42501', HINT = 'module.tasks';
    END IF;
  END IF;

  SELECT dealership_id INTO v_dealership_id
  FROM public.tasks WHERE id = p_task_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  IF NOT (SELECT d.is_active FROM public.dealerships d WHERE d.id = v_dealership_id) THEN
    RAISE EXCEPTION 'Subscription inactive';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.task_assignees
    WHERE task_id = p_task_id AND user_id = v_caller_id
  ) AND NOT public.is_saas_admin(v_caller_id) THEN
    RAISE EXCEPTION 'Access denied: you are not assigned to this task';
  END IF;

  UPDATE public.tasks
  SET
    status       = p_status,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE completed_at END
  WHERE id = p_task_id;
END;
$function$;

-- ── update_task_assignees ──
CREATE OR REPLACE FUNCTION public.update_task_assignees(p_task_id uuid, p_assignee_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id     UUID;
  v_caller_id         UUID := auth.uid();
  v_caller_dealership UUID;
BEGIN
  IF array_length(p_assignee_ids, 1) IS NULL OR array_length(p_assignee_ids, 1) < 1 THEN
    RAISE EXCEPTION 'At least one assignee is required';
  END IF;

  -- Plan tier gate on CALLER's dealership (skip for saas_admin).
  IF NOT public.is_saas_admin(v_caller_id) THEN
    SELECT dealership_id INTO v_caller_dealership
    FROM public.profiles WHERE id = v_caller_id;
    IF v_caller_dealership IS NULL
       OR NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.tasks')) THEN
      RAISE EXCEPTION 'feature_not_in_plan'
        USING ERRCODE = '42501', HINT = 'module.tasks';
    END IF;
  END IF;

  -- Lock the task row to prevent concurrent modifications
  SELECT dealership_id INTO v_dealership_id
  FROM tasks WHERE id = p_task_id FOR UPDATE;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Task not found';
  END IF;

  -- Verify caller belongs to SAME dealership AND is creator or owner
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = v_caller_id AND dealership_id = v_dealership_id
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM tasks t
    WHERE t.id = p_task_id
      AND (t.created_by = v_caller_id OR public.is_dealership_owner(v_caller_id))
  ) THEN
    RAISE EXCEPTION 'Not authorized to modify assignees';
  END IF;

  -- Remove assignees no longer in the list
  DELETE FROM task_assignees
  WHERE task_id = p_task_id
    AND user_id <> ALL(p_assignee_ids);

  -- Add new assignees
  INSERT INTO task_assignees (task_id, user_id)
  SELECT p_task_id, unnest(p_assignee_ids)
  ON CONFLICT (task_id, user_id) DO NOTHING;

  -- Keep assigned_to column in sync (first assignee) during transition
  UPDATE tasks SET assigned_to = p_assignee_ids[1] WHERE id = p_task_id;
END;
$function$;

-- ── mark_channel_read ──
CREATE OR REPLACE FUNCTION public.mark_channel_read(p_channel_id uuid, p_last_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_caller_dealership uuid;
BEGIN
    -- Plan tier gate on CALLER's dealership (skip for saas_admin).
    -- Previously gated on the channel's dealership which short-circuited
    -- when the channel didn't exist — the gate now fires regardless.
    IF NOT public.is_saas_admin(auth.uid()) THEN
      SELECT dealership_id INTO v_caller_dealership
      FROM public.profiles WHERE id = auth.uid();
      IF v_caller_dealership IS NULL
         OR NOT (SELECT public.dealership_has_feature(v_caller_dealership, 'module.messages')) THEN
        RAISE EXCEPTION 'feature_not_in_plan'
          USING ERRCODE = '42501', HINT = 'module.messages';
      END IF;
    END IF;

    -- Verify the message belongs to this channel
    IF NOT EXISTS (
        SELECT 1 FROM team_messages
        WHERE id = p_last_message_id AND channel_id = p_channel_id
    ) THEN
        RETURN;
    END IF;

    UPDATE team_channel_members
    SET last_read_message_id = p_last_message_id
    WHERE channel_id = p_channel_id
      AND user_id = auth.uid()
      AND (
          last_read_message_id IS NULL
          OR (SELECT created_at FROM team_messages WHERE id = p_last_message_id)
             > (SELECT created_at FROM team_messages WHERE id = last_read_message_id)
      );
END;
$function$;

-- ── delete_team_message ──
CREATE OR REPLACE FUNCTION public.delete_team_message(p_message_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_message               RECORD;
    v_caller_dealership_id  UUID;
    v_caller_role           TEXT;
BEGIN
    SELECT dealership_id INTO v_caller_dealership_id
    FROM profiles WHERE id = auth.uid();

    -- Explicit NULL check — give a clear "no dealership" error rather than
    -- a misleading feature_not_in_plan when the caller has no profile.
    -- saas_admin may legitimately have NULL dealership_id, so allow them
    -- through here (the existing v_message.dealership_id mismatch check
    -- still gates cross-tenant deletions for non-admins).
    IF v_caller_dealership_id IS NULL AND NOT public.is_saas_admin(auth.uid()) THEN
        RAISE EXCEPTION 'Not authorized: user has no dealership'
          USING ERRCODE = '42501';
    END IF;

    SELECT role INTO v_caller_role
    FROM user_roles WHERE user_id = auth.uid();

    -- Plan tier gate on CALLER's dealership (skip for saas_admin).
    IF NOT public.is_saas_admin(auth.uid())
       AND NOT (SELECT public.dealership_has_feature(v_caller_dealership_id, 'module.messages')) THEN
      RAISE EXCEPTION 'feature_not_in_plan'
        USING ERRCODE = '42501', HINT = 'module.messages';
    END IF;

    SELECT id, sender_id, dealership_id INTO v_message
    FROM team_messages WHERE id = p_message_id;

    IF v_message.id IS NULL THEN
        RAISE EXCEPTION 'Message not found';
    END IF;

    IF v_message.sender_id != auth.uid()
       AND v_caller_role NOT IN ('owner', 'saas_admin') THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    IF v_message.dealership_id != v_caller_dealership_id THEN
        RAISE EXCEPTION 'Not authorized to delete this message';
    END IF;

    -- Delete mentions first (FK cascade would handle it, but be explicit)
    DELETE FROM team_message_mentions WHERE message_id = p_message_id;

    -- Hard delete the message
    DELETE FROM team_messages WHERE id = p_message_id;
END;
$function$;
