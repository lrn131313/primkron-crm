-- Vanzari (Sales) audit — Slice 1 (CRIT/HIGH SQL hardening)
--
-- Closes:
--   V-S1  CRIT — sales missing INV-61 BEFORE UPDATE OF dealership_id trigger
--   V-S3  HIGH — 10 SECURITY DEFINER functions missing pg_temp in search_path
--   V-S4  HIGH — 3 functions (fn_sales_optimistic_lock, fn_prevent_payment_sale_change,
--                update_sale_notes_updated_at) missing search_path entirely
--   V-M18 LOW  — same as V-S4 (cross-frame)
--   V-S11 MED  — sales_update_admin USING vs WITH CHECK asymmetry on
--                can_manage_users (CUST-M1 shape)
--   V-S19 LOW  — sales has no FK ownership validation trigger like
--                sales_pipeline got in PIPE-S5
--
-- Deferred from this slice:
--   V-S6  HIGH — auto_generate_deal_drafts dealership-change guard. The V-S1
--                BEFORE UPDATE OF dealership_id trigger already blocks the
--                gate; V-S6 is pure belt-and-suspenders. Rewriting this
--                function inline carries body-drift risk (live def has
--                supplier_name / VAT calc / cancellation branch we don't
--                want to accidentally regress). Move to Slice 4 polish.
--
-- Pattern source: Pipeline migration `20260430120000_harden_pipeline_tenant_boundary.sql`
-- (canonical INV-61 + FK ownership trigger). Mirroring 1:1 for `sales`.

BEGIN;

-- =====================================================================
-- V-S1 — INV-61 BEFORE UPDATE OF dealership_id trigger
-- =====================================================================

CREATE OR REPLACE FUNCTION public._sales_block_dealership_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- Same value? Trigger fires on UPDATE OF column even when the value is
  -- unchanged in the SET clause; let no-op writes through.
  IF NEW.dealership_id IS NOT DISTINCT FROM OLD.dealership_id THEN
    RETURN NEW;
  END IF;

  -- Privileged DB role context — postgres / service_role / supabase_admin /
  -- supabase_auth_admin. Lets future SECURITY DEFINER admin RPCs do
  -- legitimate cross-tenant moves (data-migration tooling) without
  -- touching this lock.
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- saas_admin escape, consistent with the existing sales RLS UPDATE policy.
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Nu poți muta o vânzare între dealershipuri.'
    USING ERRCODE = 'insufficient_privilege';
END;
$function$;

DROP TRIGGER IF EXISTS _sales_block_dealership_change ON public.sales;
CREATE TRIGGER _sales_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public._sales_block_dealership_change();

-- =====================================================================
-- V-S19 — FK ownership validation trigger (mirror PIPE-S5)
-- =====================================================================
--
-- Sales FK columns:
--   customer_id              NOT NULL  → customers
--   agent_id                 NOT NULL  → profiles
--   car_id                   NULL      → cars
--   branch_id                NULL      → branches
--   trade_in_car_id          NULL      → cars
--   referred_by_customer_id  NULL      → customers
--   pipeline_deal_id         NULL      → sales_pipeline
--
-- Each must belong to NEW.dealership_id at insert/update time.
CREATE OR REPLACE FUNCTION public._sales_validate_fk_ownership()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- customer_id (NOT NULL)
  IF NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'customer_id % nu aparține dealership-ului %',
      NEW.customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- agent_id (NOT NULL) — must be a profile in same dealership
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = NEW.agent_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'agent_id % nu aparține dealership-ului %',
      NEW.agent_id, NEW.dealership_id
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

  -- trade_in_car_id (nullable)
  IF NEW.trade_in_car_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.cars
     WHERE id = NEW.trade_in_car_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'trade_in_car_id % nu aparține dealership-ului %',
      NEW.trade_in_car_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- referred_by_customer_id (nullable)
  IF NEW.referred_by_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.customers
     WHERE id = NEW.referred_by_customer_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'referred_by_customer_id % nu aparține dealership-ului %',
      NEW.referred_by_customer_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- pipeline_deal_id (nullable)
  IF NEW.pipeline_deal_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.sales_pipeline
     WHERE id = NEW.pipeline_deal_id
       AND dealership_id = NEW.dealership_id
  ) THEN
    RAISE EXCEPTION 'pipeline_deal_id % nu aparține dealership-ului %',
      NEW.pipeline_deal_id, NEW.dealership_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS _sales_validate_fk_ownership ON public.sales;
CREATE TRIGGER _sales_validate_fk_ownership
  BEFORE INSERT OR UPDATE OF
    customer_id, agent_id, car_id, branch_id,
    trade_in_car_id, referred_by_customer_id, pipeline_deal_id, dealership_id
  ON public.sales
  FOR EACH ROW EXECUTE FUNCTION public._sales_validate_fk_ownership();

-- =====================================================================
-- V-S3 / V-S4 / V-M18 — search_path = public, pg_temp on every
--                       sales-touching function
-- =====================================================================

-- V-S3: 10 SECURITY DEFINER functions on `search_path=public` (no pg_temp)
ALTER FUNCTION public.auto_advance_lead_status() SET search_path = public, pg_temp;
ALTER FUNCTION public.auto_generate_deal_drafts() SET search_path = public, pg_temp;
ALTER FUNCTION public.auto_manage_car_status() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_init_sale_remaining() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_rollup_sale_payments() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_sync_car_status_on_sale() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_validate_delivery() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_restrict_financial_secured() SET search_path = public, pg_temp;
ALTER FUNCTION public.get_dealership_stats(uuid) SET search_path = public, pg_temp;
ALTER FUNCTION public.get_monthly_sales(uuid) SET search_path = public, pg_temp;

-- V-S4 / V-M18: 3 functions with NO search_path clause at all
ALTER FUNCTION public.fn_sales_optimistic_lock() SET search_path = public, pg_temp;
ALTER FUNCTION public.fn_prevent_payment_sale_change() SET search_path = public, pg_temp;
ALTER FUNCTION public.update_sale_notes_updated_at() SET search_path = public, pg_temp;

-- =====================================================================
-- V-S11 — sales_update_admin USING vs WITH CHECK asymmetry
-- =====================================================================
--
-- USING requires can_manage_users(auth.uid()); WITH CHECK didn't.
-- Adding for symmetry. (Practical impact today is nil because USING
-- already gates entry, but a row that passes USING shouldn't be
-- updateable into a state the same admin couldn't re-edit.)

DROP POLICY IF EXISTS sales_update_admin ON public.sales;
CREATE POLICY sales_update_admin ON public.sales
  FOR UPDATE
  TO authenticated
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR public.is_saas_admin(auth.uid())
  );

COMMIT;
