-- Remove 'mechanic' from app_role enum (not used as a user role)
-- Uses column swap with CASCADE to handle all dependent policies

-- Step 1: Verify no user_roles rows use 'mechanic'
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM user_roles WHERE role = 'mechanic') THEN
    RAISE EXCEPTION 'Cannot remove mechanic role: active user_roles rows exist';
  END IF;
END $$;

-- Step 2: Create new enum
CREATE TYPE app_role_new AS ENUM ('saas_admin', 'owner', 'agent');

-- Step 3: Add new column, copy data
ALTER TABLE user_roles ADD COLUMN role_new app_role_new;
UPDATE user_roles SET role_new = role::text::app_role_new;
ALTER TABLE user_roles ALTER COLUMN role_new SET NOT NULL;

-- Step 4: Drop old column (CASCADE removes all dependent policies)
ALTER TABLE user_roles DROP COLUMN role CASCADE;
ALTER TABLE user_roles RENAME COLUMN role_new TO role;

-- Step 5: Drop old enum (CASCADE drops has_role, get_user_role functions), rename new
DROP TYPE IF EXISTS app_role CASCADE;
ALTER TYPE app_role_new RENAME TO app_role;

-- Step 5b: Recreate dropped functions with new enum
CREATE OR REPLACE FUNCTION get_user_role(p_user_id uuid)
RETURNS app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM user_roles WHERE user_id = p_user_id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION has_role(p_user_id uuid, p_role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = p_user_id AND role = p_role);
$$;

-- Step 6: Recreate all dropped policies

-- user_roles policies
CREATE POLICY "user_roles_update" ON public.user_roles FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = auth.uid() AND ur.role IN ('owner', 'saas_admin'))
  );

CREATE POLICY "Owners can assign agent roles" ON public.user_roles FOR INSERT
  WITH CHECK (
    role = 'agent' AND
    is_dealership_owner(auth.uid())
  );

-- admin_audit_log policies
CREATE POLICY "saas_admin_read_audit" ON admin_audit_log FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

CREATE POLICY "saas_admin_insert_audit" ON admin_audit_log FOR INSERT
  WITH CHECK (
    admin_id = auth.uid() AND
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

-- system_settings policy
CREATE POLICY "saas_admin_manage_settings" ON system_settings
  USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

-- feature_definitions policies
CREATE POLICY "SaaS admins can insert feature definitions" ON feature_definitions FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

CREATE POLICY "SaaS admins can update feature definitions" ON feature_definitions FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

CREATE POLICY "SaaS admins can delete feature definitions" ON feature_definitions FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'saas_admin')
  );

-- profiles policies
CREATE POLICY "profiles_insert" ON profiles FOR INSERT
  WITH CHECK (
    auth.uid() = id
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role IN ('owner', 'saas_admin'))
  );

CREATE POLICY "profiles_update" ON profiles FOR UPDATE
  USING (
    auth.uid() = id
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role IN ('owner', 'saas_admin'))
  );

CREATE POLICY "profiles_delete" ON profiles FOR DELETE
  USING (
    EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role IN ('owner', 'saas_admin'))
  );

-- team_messages policy
CREATE POLICY "message_insert" ON team_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND EXISTS (SELECT 1 FROM user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role IN ('owner', 'agent', 'saas_admin'))
  );
