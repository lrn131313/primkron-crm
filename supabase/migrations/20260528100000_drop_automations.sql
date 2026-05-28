-- Drop automations feature completely (user decision 2026-05-28).
-- Frontend removal: commit + slice context.

-- 1. Disable the daily cron that called the run-automations edge function.
DO $$
DECLARE jid bigint;
BEGIN
  SELECT jobid INTO jid FROM cron.job WHERE command ILIKE '%run-automations%' LIMIT 1;
  IF jid IS NOT NULL THEN
    PERFORM cron.unschedule(jid);
  END IF;
END $$;

-- 2. Drop the automation_rules table (CASCADE removes any policies / FKs).
DROP TABLE IF EXISTS public.automation_rules CASCADE;

-- 3. Drop automations columns from dealership_settings.
ALTER TABLE public.dealership_settings
  DROP COLUMN IF EXISTS automations_cron_enabled,
  DROP COLUMN IF EXISTS automations_last_run_at,
  DROP COLUMN IF EXISTS automations_last_run_result;

-- 4. Remove the feature_definitions row + any dealership_features entries.
-- dealership_features.feature_id has FK to feature_definitions(id), so cascade-delete by removing the parent.
DELETE FROM public.feature_definitions WHERE code = 'module.automations';

-- 5. The run-automations edge function is left dormant (no traffic from cron, no UI call).
--    It will be removed in a follow-up via the Supabase dashboard / CLI.
