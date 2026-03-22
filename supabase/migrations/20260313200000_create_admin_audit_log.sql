-- Admin audit log: tracks all super-admin actions
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL,              -- 'grant_access', 'revoke_access', 'delete_dealership', 'toggle_feature', etc.
  entity_type text NOT NULL,         -- 'dealership', 'feature', 'setting'
  entity_id text,
  entity_name text,
  details jsonb DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created ON admin_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_action ON admin_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_entity ON admin_audit_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin ON admin_audit_log(admin_id);

-- Enforce server-side timestamp to prevent backdating
CREATE OR REPLACE FUNCTION enforce_audit_created_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.created_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_audit_created_at
  BEFORE INSERT ON admin_audit_log
  FOR EACH ROW EXECUTE FUNCTION enforce_audit_created_at();

-- RLS
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "saas_admin_read_audit" ON admin_audit_log;
CREATE POLICY "saas_admin_read_audit" ON admin_audit_log
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

DROP POLICY IF EXISTS "saas_admin_insert_audit" ON admin_audit_log;
CREATE POLICY "saas_admin_insert_audit" ON admin_audit_log
  FOR INSERT WITH CHECK (
    admin_id = auth.uid() AND
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );
