-- Idempotent re-grant of pg_cron and pg_net permissions.
-- These can be silently revoked during Supabase infra updates (major upgrades, DR).
-- Run this migration periodically or after any Supabase maintenance event.

-- Ensure extensions exist
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Re-grant pg_net schema access
GRANT USAGE ON SCHEMA net TO postgres, service_role;

-- Re-grant pg_cron usage to postgres (needed for cron.schedule)
GRANT USAGE ON SCHEMA cron TO postgres;

-- Ensure cron jobs can call pg_net functions
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA net TO postgres, service_role;
