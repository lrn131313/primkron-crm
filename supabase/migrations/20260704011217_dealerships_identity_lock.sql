-- Dealership identity lock (user 2026-07-04: Setări-Firmă editable, „dar nu
-- toate"). Once onboarding completes, company_name + cui become immutable
-- from dealer sessions — the tenant's legal identity changes only through
-- the Primkron team (saas_admin). Everything else (contact, bank,
-- representative, website) stays freely editable in Settings.
--
-- SECURITY INVOKER per INV-61: a DEFINER trigger would mask current_user
-- and the privileged-context gate below would always pass.
CREATE OR REPLACE FUNCTION public._dealerships_block_identity_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_name IS NOT DISTINCT FROM OLD.company_name
     AND NEW.cui IS NOT DISTINCT FROM OLD.cui THEN
    RETURN NEW;
  END IF;

  -- Privileged contexts (service role, SECURITY DEFINER RPCs owned by
  -- postgres, migrations) pass through.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- During onboarding (not yet complete) the owner sets — and may correct —
  -- the company identity freely. A missing progress row counts as
  -- not-yet-complete.
  IF NOT EXISTS (
    SELECT 1 FROM public.onboarding_progress op
     WHERE op.dealership_id = OLD.id AND op.is_complete
  ) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION
    'Denumirea firmei și CUI-ul se modifică doar prin echipa Primkron.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

-- Execution rights: the function runs as the calling role, so authenticated
-- must be able to execute it as a trigger target.
REVOKE ALL ON FUNCTION public._dealerships_block_identity_change() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._dealerships_block_identity_change() TO authenticated;

DROP TRIGGER IF EXISTS dealerships_identity_lock ON public.dealerships;
CREATE TRIGGER dealerships_identity_lock
  BEFORE UPDATE ON public.dealerships
  FOR EACH ROW
  EXECUTE FUNCTION public._dealerships_block_identity_change();
