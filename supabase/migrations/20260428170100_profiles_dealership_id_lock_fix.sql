-- INV-61 fix — the previous trigger function (20260428170000) was
-- SECURITY DEFINER, which masks the caller's real role: inside the
-- function `current_user` is always the function owner (`postgres`),
-- so the `current_user NOT IN ('authenticated','anon')` privileged-context
-- gate always passed and the lock never fired.
--
-- Switching to SECURITY INVOKER: the trigger now runs with the same role
-- as whoever's executing the UPDATE. Authenticated PostgREST callers see
-- current_user='authenticated' and get blocked; SECURITY DEFINER caller
-- functions (create_owner_dealership etc., owned by postgres) propagate
-- their elevated current_user='postgres' into the trigger and bypass.

CREATE OR REPLACE FUNCTION public._profiles_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_caller_dealership UUID;
BEGIN
  IF NEW.dealership_id IS NOT DISTINCT FROM OLD.dealership_id THEN
    RETURN NEW;
  END IF;

  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  IF OLD.dealership_id IS NULL AND NEW.dealership_id IS NOT NULL THEN
    SELECT p.dealership_id INTO v_caller_dealership
      FROM public.profiles p
     WHERE p.id = auth.uid();

    IF v_caller_dealership = NEW.dealership_id
       AND public.is_dealership_owner(auth.uid()) THEN
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Nu aveți permisiunea să modificați dealership-ul acestui utilizator.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
