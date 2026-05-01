-- Per-session revoke + dealership self-delete.
-- Both run as SECURITY DEFINER so they can touch the `auth` schema.
-- Both verify auth.uid() ownership before mutating; failure raises with
-- standard SQLSTATE codes that surface cleanly to the client.

-- ---------- revoke_my_session ----------
-- Lets the current user terminate ONE of their own auth sessions.
-- Used by Settings → Cont → Sesiuni active per-row "Terminate".

CREATE OR REPLACE FUNCTION public.revoke_my_session(target_session_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  DELETE FROM auth.sessions
  WHERE id = target_session_id AND user_id = auth.uid();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'session not found' USING ERRCODE = '42704';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_my_session(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.revoke_my_session(uuid) TO authenticated;

COMMENT ON FUNCTION public.revoke_my_session(uuid) IS
  'Terminate one of the caller''s own auth.sessions rows. SECURITY DEFINER, scoped to auth.uid().';

-- ---------- delete_my_dealership ----------
-- Lets a dealership owner permanently delete their dealership and ALL
-- associated data via ON DELETE CASCADE: customers, deals, cars, documents,
-- team_members, profiles for agents, etc. The owner's own profile and auth
-- user are NOT deleted here — the client signs out after this RPC succeeds.
-- Storage objects (avatars, contracts, …) are purged separately by the
-- cleanup-dealership-storage edge function before this is called.

CREATE OR REPLACE FUNCTION public.delete_my_dealership()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id uuid;
  v_role text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, role
    INTO v_dealership_id, v_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'no dealership' USING ERRCODE = '42704';
  END IF;

  IF v_role <> 'owner' THEN
    RAISE EXCEPTION 'only owners can delete the dealership' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.dealerships WHERE id = v_dealership_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'dealership delete failed' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_dealership() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_dealership() TO authenticated;

COMMENT ON FUNCTION public.delete_my_dealership() IS
  'Owner-only permanent deletion of dealership row. Cascade wipes all child data. Storage purge must run BEFORE this RPC via cleanup-dealership-storage edge function.';
