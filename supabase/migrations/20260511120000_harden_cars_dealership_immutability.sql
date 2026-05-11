-- =============================================================================
-- CARS-M1 — cars.dealership_id immutability (defense in depth, 3 layers).
--
-- Mirrors 20260430090000_harden_customers_dealership_immutability.sql.
--
-- Background
-- ----------
-- The cars UPDATE policy (20260322210000:53-62) has only a USING clause.
-- Combined with `useCarMutations.ts` spreading `safeUpdates` (which exposes
-- `dealership_id` as an optional column via the Supabase-generated
-- `CarUpdate` type), any authenticated agent could transfer a car record
-- into another tenant by injecting `dealership_id` in the update payload.
--
-- Car transfer between dealerships is NOT a feature of this product.
-- A car listed at multiple dealerships gets one row per (car, dealership) —
-- independent rows, independent docs, independent history.
--
-- Defense layers
-- --------------
-- L1 (client) — useCarMutations.ts throws if updates payload contains
--   dealership_id / id / added_by / created_at / deleted_at.
--
-- L2 (RLS, this migration) — UPDATE policy gains WITH CHECK mirroring USING,
--   so Postgres rejects the row produced by SET if dealership_id changes.
--
-- L3 (trigger, this migration) — BEFORE UPDATE OF dealership_id ON cars
--   raises insufficient_privilege when an authenticated session attempts
--   the mutation. SECURITY INVOKER so current_user reflects real caller;
--   privileged DB roles (postgres / service_role) bypass automatically;
--   saas_admin bypasses to match the UPDATE policy.
-- =============================================================================

-- ── L2: RLS WITH CHECK ──────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Users can update cars" ON public.cars;
CREATE POLICY "Users can update cars"
  ON public.cars FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

-- ── L3: BEFORE UPDATE trigger blocking dealership_id mutation ───────────────

CREATE OR REPLACE FUNCTION public._cars_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER  -- INV-61: invoker so current_user reflects real caller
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

  RAISE EXCEPTION 'Nu poți muta o mașină între dealershipuri.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION public._cars_block_dealership_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS cars_block_dealership_change ON public.cars;
CREATE TRIGGER cars_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.cars
  FOR EACH ROW
  EXECUTE FUNCTION public._cars_block_dealership_change();

COMMENT ON TRIGGER cars_block_dealership_change ON public.cars IS
  'CARS-M1: blocks car transfer between dealerships from authenticated sessions. Mirror of 20260430090000 (customers) and INV-61 (profiles).';

NOTIFY pgrst, 'reload schema';
