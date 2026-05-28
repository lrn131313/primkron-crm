-- Slice C (admin overhaul): only the founder can grant or revoke saas_admin.
-- Founder UUID is stanoiloren20@gmail.com = 208b524a-3b4f-47c8-ae05-6287a4d19b9c.
-- Existing saas_admin rows are unaffected (trigger fires only on new INSERT/UPDATE).

CREATE OR REPLACE FUNCTION public._is_founder(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT uid = '208b524a-3b4f-47c8-ae05-6287a4d19b9c'::uuid;
$$;

REVOKE EXECUTE ON FUNCTION public._is_founder(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._is_founder(uuid) TO authenticated;

-- Trigger: gate INSERT/UPDATE of role='saas_admin' to the founder, EXCEPT
-- when running inside a SECURITY DEFINER RPC (current_user = 'postgres').
CREATE OR REPLACE FUNCTION public._gate_saas_admin_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid;
BEGIN
  IF NEW.role <> 'saas_admin' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.role = 'saas_admin' THEN
    RETURN NEW;
  END IF;

  IF current_user = 'postgres' OR current_user = 'supabase_admin' THEN
    RETURN NEW;
  END IF;

  caller_uid := auth.uid();
  IF caller_uid IS NULL OR NOT public._is_founder(caller_uid) THEN
    RAISE EXCEPTION 'forbidden: only the Primkron founder can grant the saas_admin role'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gate_saas_admin_role ON public.user_roles;
CREATE TRIGGER trg_gate_saas_admin_role
  BEFORE INSERT OR UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public._gate_saas_admin_role();

-- RPC: list current saas_admin members (visible to any saas_admin so the
-- Echipa section is browsable; only the founder gets the grant/revoke UI).
CREATE OR REPLACE FUNCTION public.list_saas_admins()
RETURNS TABLE(
  user_id uuid,
  email text,
  full_name text,
  is_founder boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    ur.user_id,
    au.email::text,
    COALESCE(NULLIF(p.full_name, ''), au.email)::text,
    public._is_founder(ur.user_id),
    ur.created_at
  FROM public.user_roles ur
  JOIN auth.users au ON au.id = ur.user_id
  LEFT JOIN public.profiles p ON p.id = ur.user_id
  WHERE ur.role = 'saas_admin'
    AND public.is_saas_admin(auth.uid())
  ORDER BY public._is_founder(ur.user_id) DESC, au.email;
$$;

REVOKE EXECUTE ON FUNCTION public.list_saas_admins() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_saas_admins() TO authenticated;

-- RPC: grant saas_admin to a user by email. Founder-only. Writes,
-- so VOLATILE. Logs to admin_audit_log.
CREATE OR REPLACE FUNCTION public.grant_saas_admin(p_email text)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid;
  target_uid uuid;
  target_email text;
BEGIN
  caller_uid := auth.uid();
  IF caller_uid IS NULL OR NOT public._is_founder(caller_uid) THEN
    RAISE EXCEPTION 'forbidden: only the Primkron founder can grant saas_admin'
      USING ERRCODE = '42501';
  END IF;

  SELECT id, email::text INTO target_uid, target_email
  FROM auth.users WHERE email = lower(trim(p_email));

  IF target_uid IS NULL THEN
    RAISE EXCEPTION 'no user with email %', p_email USING ERRCODE = '42704';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (target_uid, 'saas_admin')
  ON CONFLICT (user_id, role) DO NOTHING;

  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    caller_uid, 'grant_saas_admin', 'user', target_uid, target_email,
    jsonb_build_object('granted_by_email', (SELECT email FROM auth.users WHERE id = caller_uid))
  );

  RETURN target_uid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.grant_saas_admin(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.grant_saas_admin(text) TO authenticated;

-- RPC: revoke saas_admin from a user. Founder-only. Cannot revoke self.
CREATE OR REPLACE FUNCTION public.revoke_saas_admin(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_uid uuid;
  target_email text;
BEGIN
  caller_uid := auth.uid();
  IF caller_uid IS NULL OR NOT public._is_founder(caller_uid) THEN
    RAISE EXCEPTION 'forbidden: only the Primkron founder can revoke saas_admin'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id = caller_uid THEN
    RAISE EXCEPTION 'cannot revoke saas_admin from self' USING ERRCODE = '22023';
  END IF;

  IF public._is_founder(p_user_id) THEN
    RAISE EXCEPTION 'cannot revoke saas_admin from the founder' USING ERRCODE = '22023';
  END IF;

  SELECT email::text INTO target_email FROM auth.users WHERE id = p_user_id;
  DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = 'saas_admin';

  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (caller_uid, 'revoke_saas_admin', 'user', p_user_id, target_email, '{}'::jsonb);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.revoke_saas_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_saas_admin(uuid) TO authenticated;
