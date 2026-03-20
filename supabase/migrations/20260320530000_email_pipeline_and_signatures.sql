-- ============================================================
-- Email Async Pipeline (two-stage inbound) + Email Signatures
-- ============================================================

-- 1. Add 'pending_hydration' to emails status CHECK constraint
ALTER TABLE public.emails DROP CONSTRAINT IF EXISTS emails_status_check;
ALTER TABLE public.emails ADD CONSTRAINT emails_status_check
  CHECK (status IN ('draft', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received', 'pending_hydration'));

-- 2. Add email_signature to profiles (per-agent personal signature)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email_signature TEXT;

-- 3. Add email_signature + email_footer to dealership_settings (dealership-wide)
ALTER TABLE public.dealership_settings
  ADD COLUMN IF NOT EXISTS email_signature TEXT,
  ADD COLUMN IF NOT EXISTS email_footer TEXT;

-- 4. RPC: get emails stuck in pending_hydration for retry
CREATE OR REPLACE FUNCTION public.get_pending_hydration_emails()
RETURNS TABLE(id UUID, resend_email_id TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT e.id, e.resend_message_id
  FROM emails e
  WHERE e.status = 'pending_hydration'
  AND e.created_at < now() - interval '5 minutes'
  LIMIT 10;
$$;

-- Grant execute to authenticated (edge functions use service_role anyway)
GRANT EXECUTE ON FUNCTION public.get_pending_hydration_emails() TO authenticated;

-- 5. pg_cron job for retry (commented out — requires pg_cron extension + cron schema)
-- Uncomment after enabling pg_cron in Supabase dashboard:
--
-- SELECT cron.schedule(
--   'retry-pending-hydration-emails',
--   '*/5 * * * *',  -- every 5 minutes
--   $$
--   SELECT net.http_post(
--     url := current_setting('app.settings.supabase_url') || '/functions/v1/email-gateway?action=hydrate',
--     headers := jsonb_build_object(
--       'Authorization', 'Bearer ' || current_setting('app.settings.service_role_key'),
--       'Content-Type', 'application/json'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
