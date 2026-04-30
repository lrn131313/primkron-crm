-- =============================================================================
-- SET-M1 — dealership_settings.dealership_id immutability (defense in depth).
--
-- Background
-- ----------
-- The previous dealership_settings UPDATE policy (20260322210000:~330) had
-- only a USING clause:
--
--   USING (
--     dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
--     AND is_dealership_owner(auth.uid())
--     AND (SELECT d.is_active FROM dealerships d WHERE d.id = dealership_id)
--     OR is_saas_admin(auth.uid())
--   )
--
-- USING validates the OLD row only. `useUpdateDealershipSettings` accepted
-- `dealership_id` as a client-supplied parameter and spread it into the
-- update payload, opening the same shape of bug as CUST-M1: an owner could
-- in principle move their settings row into another tenant via direct REST
-- call by setting NEW.dealership_id, since no WITH CHECK validated the
-- post-SET row.
--
-- A dealership_settings row is 1:1 with a dealership; transferring it
-- between tenants is not a real feature. This migration mirrors
-- 20260430090000 (customers) by adding L2 (WITH CHECK) + L3 (trigger).
--
-- Defense layers
-- --------------
-- L1 (client) — useUpdateDealershipSettings now derives dealership_id from
--   the authenticated user's profile and ignores any caller-supplied value.
--   Surfaces tampering at the call site.
--
-- L2 (RLS, this migration) — UPDATE policy gains a WITH CHECK mirroring
--   USING, so direct REST tampering is rejected by Postgres.
--
-- L3 (trigger, this migration) — BEFORE UPDATE OF dealership_id raises
--   on authenticated sessions. SECURITY INVOKER so current_user reflects
--   the real caller; privileged DB roles bypass (future admin RPCs);
--   saas_admin bypasses (mirrors UPDATE policy).
-- =============================================================================

-- ── L2: RLS WITH CHECK ──────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Owners can update settings" ON public.dealership_settings;
CREATE POLICY "Owners can update settings"
  ON public.dealership_settings FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND public.is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND public.is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

-- ── L3: BEFORE UPDATE trigger blocking dealership_id mutation ───────────────

CREATE OR REPLACE FUNCTION public._dealership_settings_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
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

  RAISE EXCEPTION 'Nu poți muta setările între dealershipuri.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION public._dealership_settings_block_dealership_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS dealership_settings_block_dealership_change ON public.dealership_settings;
CREATE TRIGGER dealership_settings_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.dealership_settings
  FOR EACH ROW
  EXECUTE FUNCTION public._dealership_settings_block_dealership_change();

COMMENT ON TRIGGER dealership_settings_block_dealership_change ON public.dealership_settings IS
  'SET-M1: blocks dealership_settings transfer between tenants from authenticated sessions. Mirrors the customers trigger (20260430090000) and INV-61 pattern on profiles.';

NOTIFY pgrst, 'reload schema';
