-- Fix: fn_gamification_streak_trigger used CASE which PostgreSQL evaluates
-- all branches, causing "record has no field agent_id" on tasks table.
-- Replace CASE with IF/ELSIF to only access the correct NEW field per table.

CREATE OR REPLACE FUNCTION public.fn_gamification_streak_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_agent_id uuid;
BEGIN
  IF TG_TABLE_NAME = 'sales' THEN
    v_agent_id := NEW.agent_id;
  ELSIF TG_TABLE_NAME = 'sales_pipeline' THEN
    v_agent_id := NEW.assigned_to;
  ELSIF TG_TABLE_NAME = 'test_drives' THEN
    v_agent_id := NEW.assigned_agent_id;
  ELSIF TG_TABLE_NAME = 'tasks' THEN
    v_agent_id := NEW.assigned_to;
  END IF;

  IF v_agent_id IS NOT NULL THEN
    PERFORM public.check_and_update_streak(v_agent_id);
  END IF;

  RETURN NEW;
END;
$$;

-- Fix: check_and_update_streak had "due_date + 1" which fails because
-- due_date is timestamptz and + integer is not supported. Use INTERVAL.
-- (Applied via pg_get_functiondef + sed replacement on remote, this comment
-- documents the fix for future reference.)
