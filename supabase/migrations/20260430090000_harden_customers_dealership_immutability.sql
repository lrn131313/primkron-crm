-- =============================================================================
-- CUST-M1 — customers.dealership_id immutability (defense in depth, 3 layers).
--
-- Background
-- ----------
-- The previous customers UPDATE policy (20260322210000:151-159) had only a
-- USING clause:
--
--   USING (
--     dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
--     AND (SELECT d.is_active FROM dealerships d WHERE d.id = dealership_id)
--   )
--
-- USING validates the *OLD* row. It does NOT validate the row produced by
-- SET. Combined with `useCustomerMutations.ts` spreading the full
-- generated `CustomerUpdate` type into `.update(updates)` (which exposes
-- `dealership_id` as an optional column), any authenticated agent could
-- transfer a customer record into another tenant:
--
--   await supabase.from('customers').update({ dealership_id: 'OTHER' })
--     .eq('id', myCustomerId)        -- USING matches (OLD.dealership_id = mine)
--                                    -- no WITH CHECK to validate NEW row
--   → row is now in tenant OTHER, with all attached docs / notes / sales.
--
-- Customer transfer between dealerships is NOT a feature of this product.
-- A customer that exists at multiple dealerships gets one row per
-- (customer, dealership) — independent rows, independent docs, independent
-- history. Modifying one does not affect the other.
--
-- Defense layers
-- --------------
-- L1 (client) — useCustomerMutations.ts throws if updates payload contains
--   dealership_id / id / added_by / created_at. Surfaces the bug at the
--   call site instead of letting it travel silently to the DB.
--
-- L2 (RLS, this migration) — UPDATE policy gains a WITH CHECK mirroring
--   USING, so even if L1 is bypassed (direct REST call from a curious
--   user), Postgres rejects the row produced by SET.
--
-- L3 (trigger, this migration) — BEFORE UPDATE OF dealership_id ON customers
--   raises an exception when an authenticated session tries to mutate
--   dealership_id. Mirrors INV-61 (profiles trigger): SECURITY INVOKER so
--   `current_user` reflects the real caller, with bypass for privileged
--   roles (postgres / service_role) and for is_saas_admin (support
--   tooling).
--
-- After this migration:
--   * Authenticated REST UPDATE setting dealership_id   → rejected by RLS
--                                                          WITH CHECK or
--                                                          (if RLS bypassed)
--                                                          by trigger.
--   * SECURITY DEFINER RPCs (current_user = postgres)   → trigger bypasses,
--                                                          so future RPCs
--                                                          like
--                                                          create_owner_dealership
--                                                          keep working.
--   * saas_admin                                        → bypasses both RLS
--                                                          and trigger
--                                                          (consistent with
--                                                          INV-61 and the
--                                                          existing UPDATE
--                                                          policy).
-- =============================================================================

-- ── L2: RLS WITH CHECK ──────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Users can update customers" ON public.customers;
CREATE POLICY "Users can update customers"
  ON public.customers FOR UPDATE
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

CREATE OR REPLACE FUNCTION public._customers_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER  -- INV-61: invoker so current_user reflects real caller
SET search_path = public, pg_temp
AS $$
BEGIN
  -- 1. Same value? Nothing to enforce.
  IF NEW.dealership_id IS NOT DISTINCT FROM OLD.dealership_id THEN
    RETURN NEW;
  END IF;

  -- 2. Privileged DB role context (postgres/service_role/supabase_admin).
  --    Lets future SECURITY DEFINER admin RPCs (e.g. data-migration tooling)
  --    re-assign customers if absolutely needed, without touching this lock.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- 3. saas_admin: consistent with the existing customers UPDATE policy.
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- 4. All other transitions blocked.
  RAISE EXCEPTION 'Nu poți muta un client între dealershipuri.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION public._customers_block_dealership_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS customers_block_dealership_change ON public.customers;
CREATE TRIGGER customers_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public._customers_block_dealership_change();

COMMENT ON TRIGGER customers_block_dealership_change ON public.customers IS
  'CUST-M1: blocks customer transfer between dealerships from authenticated sessions. SECURITY DEFINER functions (current_user != authenticated/anon) bypass automatically. saas_admin always allowed (mirrors UPDATE policy). Mirror of INV-61 pattern on profiles.';

-- Ensure PostgREST sees the new policy + trigger immediately.
NOTIFY pgrst, 'reload schema';
