-- =====================================================================
-- Resend bounce tracking — add email_status to dealerships.
--
-- Resend sends webhook events when an email bounces (hard) or the
-- recipient marks it as spam ("complained"). We mirror those into
-- `dealerships.email_status` so the admin UI can surface a warning
-- before sending another email to the same address.
--
-- States:
--   'valid'     — never bounced (default)
--   'bounced'   — hard bounce (typo'd email, mailbox closed, etc.)
--   'complained'— recipient flagged as spam
--
-- A successful `email.delivered` resets the status back to 'valid' (so
-- temporary outages don't permanently flag a dealership).
-- =====================================================================

BEGIN;

ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'valid'
    CHECK (email_status IN ('valid', 'bounced', 'complained')),
  ADD COLUMN IF NOT EXISTS email_status_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_status_reason text;

NOTIFY pgrst, 'reload schema';

COMMIT;
