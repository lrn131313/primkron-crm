-- Fix review issues found by DeepSeek R1 on admin_audit_log

-- 1. CRITICAL: Add ON DELETE SET NULL for admin_id (preserve audit trail when user deleted)
ALTER TABLE admin_audit_log ALTER COLUMN admin_id DROP NOT NULL;
ALTER TABLE admin_audit_log DROP CONSTRAINT IF EXISTS admin_audit_log_admin_id_fkey;
ALTER TABLE admin_audit_log ADD CONSTRAINT admin_audit_log_admin_id_fkey
  FOREIGN KEY (admin_id) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. WARNING: Explicit deny UPDATE/DELETE on audit log (immutable records)
DROP POLICY IF EXISTS "deny_audit_update" ON admin_audit_log;
CREATE POLICY "deny_audit_update" ON admin_audit_log
  FOR UPDATE USING (false);

DROP POLICY IF EXISTS "deny_audit_delete" ON admin_audit_log;
CREATE POLICY "deny_audit_delete" ON admin_audit_log
  FOR DELETE USING (false);

-- 3. INFO: Add composite index for common queries (admin_id + date range)
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_created
  ON admin_audit_log(admin_id, created_at DESC);
