-- Add activity_log to the supabase_realtime publication so the
-- admin dashboard can subscribe to cross-tenant INSERTs.
-- saas_admin already has RLS-allowed cross-tenant SELECT (see 20260322210000).
ALTER PUBLICATION supabase_realtime ADD TABLE public.activity_log;
