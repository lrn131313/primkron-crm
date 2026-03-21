-- Login history table (auth.audit_log_entries is empty on this Supabase instance)
CREATE TABLE IF NOT EXISTS login_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action text NOT NULL DEFAULT 'login',
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Index for fast user lookups
CREATE INDEX idx_login_history_user_id ON login_history(user_id, created_at DESC);

-- RLS: users can only see their own history
ALTER TABLE login_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own login history"
  ON login_history FOR SELECT
  USING (user_id = auth.uid());

-- RPC to record a login event (captures IP from request headers)
CREATE OR REPLACE FUNCTION record_login_event(p_user_agent text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ip text;
BEGIN
  -- Extract client IP from Supabase request headers
  v_ip := coalesce(
    current_setting('request.headers', true)::json->>'x-forwarded-for',
    current_setting('request.headers', true)::json->>'x-real-ip',
    'unknown'
  );
  -- Take first IP if comma-separated (proxy chain)
  v_ip := split_part(v_ip, ',', 1);

  INSERT INTO public.login_history (user_id, action, ip_address, user_agent)
  VALUES (auth.uid(), 'login', v_ip, p_user_agent);

  -- Keep only last 100 entries per user
  DELETE FROM public.login_history
  WHERE id IN (
    SELECT id FROM public.login_history
    WHERE user_id = auth.uid()
    ORDER BY created_at DESC
    OFFSET 100
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION record_login_event(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION record_login_event(text) TO authenticated;

-- Update get_my_login_history to read from our table instead
CREATE OR REPLACE FUNCTION get_my_login_history()
RETURNS TABLE (
  id uuid,
  action text,
  created_at timestamptz,
  ip_address text,
  provider text
) LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT
    h.id,
    h.action,
    h.created_at,
    h.ip_address,
    NULL::text AS provider
  FROM public.login_history h
  WHERE h.user_id = auth.uid()
  ORDER BY h.created_at DESC
  LIMIT 50;
$$;
