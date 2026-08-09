-- =============================================================================
-- PIPE-M1, PIPE-S5, PIPE-S6 — sales_pipeline tenant boundary hardening.
--
-- Three concerns ship in one migration because they all close the same
-- vector — "writes against sales_pipeline can land cross-tenant data".
-- Defense-in-depth so a future regression on one layer doesn't reopen the
-- gap.
--
-- L2/L3 mirror 20260430090000_harden_customers_dealership_immutability.sql
-- (CUST-M1). Customer-side comments apply equally here — read that file
-- for the full rationale on the three-layer pattern.
--
-- Layer summary
-- -------------
-- L1 — clients.   `usePipelineMutations.buildPatch` already whitelists
--     PATCHABLE_COLUMNS so dealership_id / id / created_at / deleted_at /
--     added_by never reach the wire. The `addDealMutation` INSERT path
--     stamps dealership_id from the auth profile, so the only direct write
--     surface a hostile client could abuse is REST `PATCH
--     /sales_pipeline?id=eq.<x>` — closed by L2 + L3 below.
--
-- L2 — RLS WITH CHECK on UPDATE policy. Mirrors USING. Without this, the
--     UPDATE policy validates the OLD row only, letting a row migrate
--     dealerships through a SET dealership_id = ... clause.
--
-- L3 — BEFORE UPDATE OF dealership_id trigger. Defense-in-depth in case
--     a future RLS regression drops WITH CHECK. SECURITY INVOKER so
--     `current_user` reflects the real caller; SECURITY DEFINER admin
--     RPCs (postgres / service_role) bypass automatically; saas_admin
--     bypasses (mirrors UPDATE policy).
--
-- L4 — BEFORE INSERT OR UPDATE OF customer_id/car_id/assigned_to/
--     branch_id/dealership_id ownership trigger. Validates each FK
--     points at a row in the same dealership. SECURITY DEFINER so it
--     can read FK target tables that are RLS-gated. This is the only
--     layer that closes PIPE-S5 — `pipeline_update_deal` (RPC v3) does
--     not validate FK ownership, so without this trigger an attacker
--     can `UPDATE sales_pipeline SET customer_id = '<other-tenant>'`
--     directly via the RPC and the row passes (FK constraints don't
--     care about tenancy).
--
-- L5 — `_validate_pipeline_stage_transition` sales lookup picks up an
--     `AND dealership_id = p_dealership_id` filter. The contracts lookup
--     in the same function already does this. INV-54 says scope by
--     dealership_id even when the join column looks unique.
-- =============================================================================

-- ── L2: RLS WITH CHECK on UPDATE ────────────────────────────────────────────

DROP POLICY IF EXISTS "Users can update deals" ON public.sales_pipeline;
CREATE POLICY "Users can update deals"
  ON public.sales_pipeline FOR UPDATE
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

-- ── L3: BEFORE UPDATE OF dealership_id immutability trigger ─────────────────

CREATE OR REPLACE FUNCTION public._sales_pipeline_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER  -- INV-61 pattern: invoker so current_user reflects caller
SET search_path = public, pg_temp
AS $$
BEGIN
  -- 1. Same value? Trigger on column UPDATE OF list still fires when the
  --    column is in the SET clause regardless of whether the value changed,
  --    so this guard is required to keep no-op writes (and the
  --    pipeline_update_deal RPC, which always SETs dealership_id-adjacent
  --    columns) from raising.
  IF NEW.dealership_id IS NOT DISTINCT FROM OLD.dealership_id THEN
    RETURN NEW;
  END IF;

  -- 2. Privileged DB role context — postgres / service_role / supabase_admin
  --    / supabase_auth_admin. Lets future SECURITY DEFINER admin RPCs do
  --    legitimate cross-tenant moves (e.g. data-migration tooling) without
  --    touching this lock.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- 3. saas_admin: consistent with the existing sales_pipeline UPDATE policy
  --    (sees `OR is_saas_admin(auth.uid())`).
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- 4. All other transitions blocked.
  RAISE EXCEPTION 'Nu poți muta o oportunitate între dealershipuri.'
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

REVOKE ALL ON FUNCTION public._sales_pipeline_block_dealership_change() FROM PUBLIC;

DROP TRIGGER IF EXISTS sales_pipeline_block_dealership_change ON public.sales_pipeline;
CREATE TRIGGER sales_pipeline_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION public._sales_pipeline_block_dealership_change();

COMMENT ON TRIGGER sales_pipeline_block_dealership_change ON public.sales_pipeline IS
  'PIPE-M1 L3: blocks deal transfer between dealerships from authenticated sessions. SECURITY DEFINER admin RPCs bypass automatically. saas_admin always allowed (mirrors UPDATE policy). Mirror of customers_block_dealership_change (20260430090000).';

-- ── L4: FK ownership validation trigger ─────────────────────────────────────
--
-- Validates that customer_id / car_id / assigned_to / branch_id all belong
-- to NEW.dealership_id on every INSERT and on UPDATE that touches those
-- columns. SECURITY DEFINER because it must read the FK target tables, all
-- of which are RLS-gated against the caller's dealership — a hostile
-- cross-tenant write wouldn't be SELECTable by the caller, but the FK
-- constraint accepts it because constraints bypass RLS. So a separate
-- DEFINER lookup is the only way to enforce ownership at write time.
--
-- The trigger fires with `BEFORE INSERT OR UPDATE OF <fk-cols>,
-- dealership_id`: every INSERT goes through it, and any UPDATE that mutates
-- one of the four FKs (or dealership_id, even though L3 typically blocks
-- that) re-validates against the new tenant.

CREATE OR REPLACE FUNCTION public._sales_pipeline_validate_fk_ownership()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  -- customer_id (NOT NULL) — soft-deleted customers OK; the constraint we
  -- enforce is "the customer has always belonged to this tenant", which
  -- soft-delete doesn't change. Hard-deleted rows are caught by the FK
  -- constraint itself (REFERENCES customers ON DELETE CASCADE).
  IF NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'customer_id % nu aparține dealership-ului %',
      NEW.customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- car_id (nullable)
  IF NEW.car_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cars
     WHERE id = NEW.car_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'car_id % nu aparține dealership-ului %',
      NEW.car_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- assigned_to (NOT NULL) — must be a profile in same dealership.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = NEW.assigned_to
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'assigned_to % nu aparține dealership-ului %',
      NEW.assigned_to, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- branch_id (nullable)
  IF NEW.branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.branches
     WHERE id = NEW.branch_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'branch_id % nu aparține dealership-ului %',
      NEW.branch_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public._sales_pipeline_validate_fk_ownership() FROM PUBLIC;

DROP TRIGGER IF EXISTS sales_pipeline_validate_fk_ownership ON public.sales_pipeline;
CREATE TRIGGER sales_pipeline_validate_fk_ownership
  BEFORE INSERT OR UPDATE OF customer_id, car_id, assigned_to, branch_id, dealership_id
  ON public.sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION public._sales_pipeline_validate_fk_ownership();

COMMENT ON TRIGGER sales_pipeline_validate_fk_ownership ON public.sales_pipeline IS
  'PIPE-S5: validates customer_id / car_id / assigned_to / branch_id all belong to NEW.dealership_id. Fires BEFORE INSERT and BEFORE UPDATE of any of those columns or dealership_id. SECURITY DEFINER bypasses RLS to read FK target tables.';

-- ── L5: _validate_pipeline_stage_transition — scope sales lookup + pg_temp ──
--
-- Body otherwise identical to 20260427100000:13-73 except:
--   * `AND dealership_id = p_dealership_id` added to the sales EXISTS lookup
--     (PIPE-S6).
--   * `SET search_path = public, pg_temp` (PIPE-S2 — pulled into this
--     migration so the v4-of-this-function lands once).
--   * Schema-qualified relations (`public.sales`, `public.contracts`).

CREATE OR REPLACE FUNCTION public._validate_pipeline_stage_transition(
  p_deal_id UUID,
  p_dealership_id UUID,
  p_old_stage TEXT,
  p_new_stage TEXT,
  p_customer_id UUID,
  p_car_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_has_sale BOOLEAN;
  v_has_contract BOOLEAN;
BEGIN
  IF p_new_stage NOT IN (
    'nou', 'contactat', 'interesat', 'oferta_trimisa', 'negociere',
    'castigat', 'pierdut'
  ) THEN
    RAISE EXCEPTION 'Etapă invalidă: %', p_new_stage
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_old_stage = 'castigat' AND p_new_stage <> 'castigat' THEN
    -- PIPE-S6: scope by dealership_id. pipeline_deal_id is unique-ish so
    -- cross-tenant collisions are unlikely, but INV-54 mandates the gate.
    SELECT EXISTS (
      SELECT 1 FROM public.sales
       WHERE pipeline_deal_id = p_deal_id
         AND dealership_id = p_dealership_id
         AND deleted_at IS NULL
    ) INTO v_has_sale;

    IF v_has_sale THEN
      RAISE EXCEPTION
        'Această oportunitate are o vânzare înregistrată. Ștergeți vânzarea înainte de a schimba etapa.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF p_customer_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.contracts
         WHERE customer_id = p_customer_id
           AND dealership_id = p_dealership_id
           AND status = 'signed'
           AND (p_car_id IS NULL OR car_id = p_car_id)
      ) INTO v_has_contract;

      IF v_has_contract THEN
        RAISE EXCEPTION
          'Această oportunitate are un contract semnat. Anulați contractul înainte de a schimba etapa.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
