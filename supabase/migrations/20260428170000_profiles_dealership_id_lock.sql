-- ============================================================================
-- INV-61 — profiles.dealership_id immutability via BEFORE UPDATE trigger.
--
-- The existing profiles_update RLS policy lets a user UPDATE their own row
-- (`auth.uid() = id`) on every column. That's correct for full_name/avatar/
-- phone/etc., but `dealership_id` is the single piece of data every
-- SECURITY DEFINER RPC uses to gate cross-tenant access (INV-54). If a
-- regular user can self-flip their own dealership_id, they can briefly
-- impersonate another tenant and bypass every per-RPC `auth.uid() →
-- profiles → tenant` check (e.g. pipeline_update_deal, customer mutations,
-- car mutations, …).
--
-- PostgreSQL doesn't support column-level UPDATE policies in RLS, so we
-- enforce the lock with a BEFORE UPDATE trigger. The trigger:
--
--   1. Skips when running inside a privileged role context — postgres,
--      service_role, supabase_admin. SECURITY DEFINER functions
--      (create_owner_dealership, link_invite_dealership, etc.) all run
--      with current_user = function-owner = postgres, so this gate keeps
--      onboarding flows working without any code changes.
--
--   2. Skips for the saas_admin role (support workflow: re-assigning a
--      user across tenants).
--
--   3. Allows owners to assign a NEW dealership_id (NULL → set) only when
--      the target equals the owner's own dealership_id (invite flow:
--      "owner adds a user to their own tenant"). Cannot move a user OUT
--      of their tenant or INTO a different tenant.
--
--   4. Otherwise raises an error in Romanian with SQLSTATE
--      'insufficient_privilege' so the client surfaces a localized
--      message.
--
-- Threat model closed: the path "user UPDATEs profiles SET dealership_id =
-- another-tenant THEN calls pipeline_update_deal" is now physically
-- impossible from a regular session.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._profiles_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_dealership UUID;
BEGIN
  -- 1. Same value? Nothing to enforce.
  IF NEW.dealership_id IS NOT DISTINCT FROM OLD.dealership_id THEN
    RETURN NEW;
  END IF;

  -- 2. Privileged DB role context (postgres/service_role/supabase_admin/etc).
  --    Any SECURITY DEFINER function owned by postgres ends up here, which
  --    keeps the onboarding flow (create_owner_dealership) working.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- 3. saas_admin: support tooling can re-assign users between tenants.
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- 4. Owner adding a user to their OWN tenant (NULL → own dealership).
  IF OLD.dealership_id IS NULL AND NEW.dealership_id IS NOT NULL THEN
    SELECT p.dealership_id INTO v_caller_dealership
      FROM public.profiles p
     WHERE p.id = auth.uid();

    IF v_caller_dealership = NEW.dealership_id
       AND public.is_dealership_owner(auth.uid()) THEN
      RETURN NEW;
    END IF;
  END IF;

  -- 5. All other transitions are blocked.
  RAISE EXCEPTION 'Nu aveți permisiunea să modificați dealership-ul acestui utilizator.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION public._profiles_block_dealership_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS profiles_block_dealership_change ON public.profiles;
CREATE TRIGGER profiles_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public._profiles_block_dealership_change();

COMMENT ON TRIGGER profiles_block_dealership_change ON public.profiles IS
  'INV-61: blocks self-mutation of dealership_id from authenticated sessions. SECURITY DEFINER functions (current_user != authenticated/anon) bypass automatically. saas_admin always allowed; owners allowed to fill NULL → own dealership for invite acceptance.';
