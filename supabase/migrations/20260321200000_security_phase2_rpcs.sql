-- Phase 2 Security: RPC functions for sessions + login history
-- These query auth.* tables which are not directly accessible via PostgREST

-- Get current user's active sessions
CREATE OR REPLACE FUNCTION get_my_sessions()
RETURNS TABLE (
  session_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  ip text,
  user_agent text,
  aal text,
  is_current boolean
) LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT
    s.id,
    s.created_at,
    s.updated_at,
    host(s.ip)::text,
    s.user_agent,
    s.aal::text,
    s.id = ((auth.jwt() ->> 'session_id')::uuid)
  FROM auth.sessions s
  WHERE s.user_id = auth.uid()
    AND (s.not_after IS NULL OR s.not_after > now())
  ORDER BY s.updated_at DESC
  LIMIT 20;
$$;

-- Get current user's login history from audit log
CREATE OR REPLACE FUNCTION get_my_login_history()
RETURNS TABLE (
  id uuid,
  action text,
  created_at timestamptz,
  ip_address text,
  provider text
) LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT
    a.id,
    a.payload->>'action',
    a.created_at,
    a.ip_address::text,
    a.payload->'traits'->>'provider'
  FROM auth.audit_log_entries a
  WHERE a.payload->>'actor_id' = auth.uid()::text
    AND a.payload->>'action' IN ('login', 'logout', 'user_signedup')
  ORDER BY a.created_at DESC
  LIMIT 50;
$$;

-- Revoke from public, grant to authenticated only
REVOKE EXECUTE ON FUNCTION get_my_sessions() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION get_my_login_history() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION get_my_sessions() TO authenticated;
GRANT EXECUTE ON FUNCTION get_my_login_history() TO authenticated;

-- NOTE: Index on auth.audit_log_entries((payload->>'actor_id')) would improve
-- performance but requires table ownership. Create via Supabase Dashboard SQL
-- editor (as postgres role) if needed.
