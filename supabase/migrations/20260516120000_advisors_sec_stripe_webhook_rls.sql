-- Advisors audit — SEC-E2 (CRITICAL)
-- get_advisors security: rls_disabled_in_public on public.stripe_webhook_events.
--
-- Verified live: RLS disabled, 0 policies, and anon + authenticated both hold
-- DELETE/INSERT/SELECT/UPDATE/TRUNCATE (default broad GRANT leaked onto this
-- table). The table is public-schema → reachable via the Data API. Any
-- unauthenticated client could read Stripe webhook payloads, forge events,
-- or wipe the audit trail.
--
-- Only legitimate writer: the `stripe-webhook` edge function, which uses the
-- service_role key (bypasses RLS + retains its grants). No app code reads
-- this table as anon/authenticated (verified: grep src/ api/ → only the edge
-- function + generated types). Locking it to service_role only is safe.

ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.stripe_webhook_events FROM anon, authenticated;

-- service_role keeps full access (it bypasses RLS anyway); make intent explicit.
GRANT ALL ON public.stripe_webhook_events TO service_role;

-- No policies for anon/authenticated: RLS-enabled + no policy = deny-all to
-- those roles, which is the correct posture for a webhook sink.
