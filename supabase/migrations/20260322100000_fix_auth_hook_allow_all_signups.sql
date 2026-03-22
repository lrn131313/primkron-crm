-- Fix: Allow ALL signups (both email and Google) from any origin
-- The Before User Created hook was blocking Google signups from primkron.ro
-- Protection against unauthorized access is handled in the CRM's AuthProvider:
--   - No profile → sign out + error message
--   - No subscription → sign out + error message
-- Orphan auth.users entries are cleaned up by pg_cron

-- Update hook to allow all signups (hook stays as logging/future use)
CREATE OR REPLACE FUNCTION public.hook_before_user_created(event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Allow all signups — authorization is handled at the application level
  -- (AuthProvider checks profile + subscription before granting access)
  RETURN jsonb_build_object('decision', 'continue');
END;
$$;

-- Cleanup job: delete orphan auth.users entries (no profile after 1 hour)
-- These are created when someone tries Google login on app.primkron.ro without an account
CREATE OR REPLACE FUNCTION public.cleanup_orphan_auth_users()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM auth.users au
  WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = au.id
  )
  AND au.created_at < now() - interval '1 hour';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cleanup_orphan_auth_users() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.cleanup_orphan_auth_users() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_orphan_auth_users() FROM anon;

-- pg_cron: cleanup orphan accounts every 6 hours
SELECT cron.schedule(
  'cleanup-orphan-auth-users',
  '0 */6 * * *',
  $$SELECT public.cleanup_orphan_auth_users()$$
);
