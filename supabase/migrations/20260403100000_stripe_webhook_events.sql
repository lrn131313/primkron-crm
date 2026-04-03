-- Add activated_at column to subscriptions (required by checkout.session.completed handler)
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ;

-- Idempotency table for Stripe webhook events
CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id TEXT PRIMARY KEY,                 -- Stripe event ID (evt_...)
  type TEXT NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for cleanup job
CREATE INDEX idx_stripe_events_processed ON stripe_webhook_events (processed_at);

-- pg_cron: auto-purge events older than 90 days (runs weekly, Sunday 3am)
SELECT cron.schedule(
  'cleanup-stripe-events',
  '0 3 * * 0',
  $$DELETE FROM stripe_webhook_events WHERE processed_at < NOW() - INTERVAL '90 days'$$
);
