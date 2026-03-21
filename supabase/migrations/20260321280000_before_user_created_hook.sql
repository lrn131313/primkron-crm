-- Before User Created Auth Hook
-- Prevents OAuth signup for users without an existing profile (invite-only)
-- Email/password signup is still allowed (for website registration flow)

CREATE OR REPLACE FUNCTION public.hook_before_user_created(event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text;
  v_provider text;
BEGIN
  v_email := event->'user'->>'email';
  v_provider := event->'user'->'app_metadata'->>'provider';

  -- Allow email/password signups (website registration flow)
  IF v_provider = 'email' THEN
    RETURN jsonb_build_object('decision', 'continue');
  END IF;

  -- For OAuth providers (google, etc.): only allow if email already exists in profiles
  IF EXISTS (
    SELECT 1 FROM public.profiles WHERE email = v_email
  ) THEN
    -- Existing user — allow OAuth to link/create auth.users entry
    RETURN jsonb_build_object('decision', 'continue');
  END IF;

  -- No profile found — reject signup
  RETURN jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Nu există un cont asociat cu acest email. Contactează administratorul dealership-ului.'
    )
  );
END;
$$;

-- Grant execute to supabase_auth_admin (required for auth hooks)
GRANT EXECUTE ON FUNCTION public.hook_before_user_created(jsonb) TO supabase_auth_admin;
REVOKE EXECUTE ON FUNCTION public.hook_before_user_created(jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.hook_before_user_created(jsonb) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.hook_before_user_created(jsonb) FROM anon;
