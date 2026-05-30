-- D7: admin-only team-member detail. saas_admin gate; returns the member profile
-- (minus the notification_preferences blob), their roles, and recent login history
-- (with ip_address/user_agent — login_history RLS is own-rows-only, so this RPC is
-- the only admin path to it). No password / auth secrets are ever exposed.
CREATE OR REPLACE FUNCTION public.admin_member_detail(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'profile', to_jsonb(p.*) - 'notification_preferences',
    'roles', COALESCE(
      (SELECT jsonb_agg(ur.role ORDER BY ur.role) FROM public.user_roles ur WHERE ur.user_id = p.id),
      '[]'::jsonb
    ),
    'login_history', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', lh.id,
        'action', lh.action,
        'ip_address', lh.ip_address,
        'user_agent', lh.user_agent,
        'created_at', lh.created_at
      ) ORDER BY lh.created_at DESC)
      FROM (
        SELECT * FROM public.login_history
        WHERE user_id = p.id
        ORDER BY created_at DESC
        LIMIT 20
      ) lh
    ), '[]'::jsonb)
  ) INTO v
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v IS NULL THEN
    RAISE EXCEPTION 'member_not_found' USING ERRCODE = 'P0002';
  END IF;

  RETURN v;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_member_detail(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_member_detail(uuid) TO authenticated;
