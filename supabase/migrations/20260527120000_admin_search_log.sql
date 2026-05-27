-- Audit log for Cmd+K palette searches (PII access trail).
-- saas_admin can see all rows; only the admin_search SECURITY DEFINER RPC inserts.
BEGIN;

CREATE TABLE public.admin_search_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query text NOT NULL,
  result_count int NOT NULL,
  categories jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_search_log_user_created
  ON public.admin_search_log (user_id, created_at DESC);

ALTER TABLE public.admin_search_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY admin_search_log_saas_read
  ON public.admin_search_log
  FOR SELECT
  USING ((SELECT public.is_saas_admin(auth.uid())));

-- No insert/update/delete policy — only the SECURITY DEFINER RPC writes.

COMMIT;
