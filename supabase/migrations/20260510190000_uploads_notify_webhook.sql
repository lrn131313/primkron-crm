-- =====================================================================
-- Database Webhook — call notify-template-upload edge function on every
-- INSERT into dealership_template_uploads. Uses the Supabase-supplied
-- `supabase_functions.http_request` trigger helper (same machinery as
-- the dashboard "Database Webhooks" feature).
--
-- Authentication: the trigger sends an `x-webhook-secret` header that
-- the edge function validates against `WEBHOOK_SECRET` (set in function
-- secrets, NOT here). To re-apply this migration on a new project:
--   1. Generate a fresh 32-byte hex secret: `openssl rand -hex 32`
--   2. Set it as a Supabase function secret named WEBHOOK_SECRET
--      (PATCH /v1/projects/{ref}/secrets).
--   3. Replace the placeholder below with the same value before APPLY.
--
-- The secret is intentionally a literal in the trigger args because
-- pg_trigger stores it in plaintext anyway (visible to anyone with
-- pg_read_server_files); rotating means dropping + recreating the
-- trigger plus updating the function secret. There's no benefit to
-- vaulting it.
--
-- Idempotent: DROP TRIGGER IF EXISTS lets us re-run safely.
-- =====================================================================

BEGIN;

DROP TRIGGER IF EXISTS notify_template_upload_webhook ON public.dealership_template_uploads;

CREATE TRIGGER notify_template_upload_webhook
  AFTER INSERT ON public.dealership_template_uploads
  FOR EACH ROW
  EXECUTE FUNCTION supabase_functions.http_request(
    'https://rlimecnytanppzmgbtlp.supabase.co/functions/v1/notify-template-upload',
    'POST',
    '{"Content-Type":"application/json","x-webhook-secret":"<REPLACE_WITH_WEBHOOK_SECRET_BEFORE_APPLY>"}',
    '{}',
    '5000'
  );

COMMIT;
