-- =============================================================================
-- Migration: Setup pg_cron + pg_net for scheduled task automation
-- Prerequisites: Enable pg_cron and pg_net extensions via Supabase Dashboard
-- =============================================================================

-- 1. Enable extensions (safe to re-run — IF NOT EXISTS)
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 2. Add tracking fields to automation_rules
ALTER TABLE public.automation_rules
  ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_run_tasks_created INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_run_error TEXT;

-- 3. Add cron tracking to dealership_settings
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS automations_cron_enabled BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS automations_last_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS automations_last_run_result JSONB;

-- 4. Create the cron job that calls run-automations Edge Function daily at 07:00 UTC
-- NOTE: This requires project_url and service_role_key stored in Supabase Vault
-- Run these manually in SQL Editor AFTER this migration:
--
--   SELECT vault.create_secret('https://rlimecnytanppzmgbtlp.supabase.co', 'project_url');
--   SELECT vault.create_secret('<YOUR_SERVICE_ROLE_KEY>', 'service_role_key');
--
-- Then uncomment and run the cron.schedule below:

-- Schedule cron jobs ONLY if Vault secrets exist
-- This prevents failures on environments without Vault configured
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'project_url')
     AND EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'service_role_key')
  THEN
    -- Schedule: every day at 07:00 UTC (10:00 Romania time in summer)
    PERFORM cron.schedule(
      'daily-run-automations',
      '0 7 * * *',
      $cron$
      SELECT
        net.http_post(
          url := (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'project_url'
          ) || '/functions/v1/run-automations',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (
              SELECT decrypted_secret
              FROM vault.decrypted_secrets
              WHERE name = 'service_role_key'
            )
          ),
          body := jsonb_build_object(
            'source', 'pg_cron',
            'run_at', now()::text
          )
        ) AS request_id;
      $cron$
    );

    -- Schedule SPV inbox sync daily at 08:00 UTC
    PERFORM cron.schedule(
      'daily-sync-spv-inbox',
      '0 8 * * *',
      $cron$
      SELECT
        net.http_post(
          url := (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'project_url'
          ) || '/functions/v1/anaf-proxy',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (
              SELECT decrypted_secret
              FROM vault.decrypted_secrets
              WHERE name = 'service_role_key'
            )
          ),
          body := jsonb_build_object(
            'action', 'sync_inbox',
            'source', 'pg_cron',
            'zile', 7
          )
        ) AS request_id;
      $cron$
    );

    RAISE NOTICE 'Cron jobs scheduled successfully';
  ELSE
    RAISE WARNING 'Vault secrets (project_url, service_role_key) not found — skipping cron job setup. Add secrets via SQL Editor and re-run.';
  END IF;
END $$;

-- =============================================================================
-- Audit #13 — pg_cron Monitoring Notes
-- =============================================================================
-- The cron jobs above are monitored via two mechanisms:
--
-- 1. Dashboard KPI card "Ultima Automatizare" (StatsCards.tsx) reads
--    dealership_settings.automations_last_run_at — updated by the
--    run-automations Edge Function on every successful run.
--
-- 2. pg_cron execution history is available in cron.job_run_details:
--
--    SELECT jobid, job_name, status, return_message, start_time, end_time
--    FROM cron.job_run_details
--    ORDER BY start_time DESC
--    LIMIT 20;
--
-- 3. To check if jobs are registered:
--
--    SELECT jobid, schedule, command, jobname
--    FROM cron.job
--    WHERE jobname IN ('daily-run-automations', 'daily-sync-spv-inbox');
--
-- 4. Failed runs: the Edge Function writes errors to
--    automation_rules.last_run_error and dealership_settings.automations_last_run_result.
--    If automations_last_run_at stops updating, the dashboard card shows stale date.
-- =============================================================================
