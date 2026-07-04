-- ============================================================
-- Multi-tenant RLS hardening (2026-07-04)
-- Closes PROVEN cross-tenant / privilege holes (each verified live by
-- exploiting it as the real `authenticated` role, then re-checking it is
-- blocked after this migration):
--   C3 profiles SELECT   — any authenticated user read ALL tenants' PII
--   C4 profiles UPDATE/DELETE — any owner edits/deletes any tenant's profile
--                              (is_active=false = remote account lockout)
--   C2 profiles INSERT   — owner plants a profile row in a FOREIGN tenant
--                          (that 2nd account then reads the victim's data)
--   C6 dealerships.is_active/subscription self-write — paywall bypass
--      (is_active gates 60+ business tables' RLS)
--   C1/C5 user_roles role reassignment — ALSO removes the accidental
--      infinite recursion (42P17) that currently makes EVERY authenticated
--      user_roles UPDATE fail (so legit agent-role management was broken too)
-- The get_my_dealership_id()/get_user_dealership_id() helpers are SECURITY
-- DEFINER, so referencing them inside the profiles policy does NOT re-enter
-- profiles RLS — no recursion.
-- ============================================================

-- 1. profiles: scope every command to the caller's own dealership -------------
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
CREATE POLICY "profiles_select" ON public.profiles FOR SELECT
USING (
  id = (SELECT auth.uid())
  OR public.is_saas_admin((SELECT auth.uid()))
  OR dealership_id = public.get_my_dealership_id()
);

DROP POLICY IF EXISTS "profiles_update" ON public.profiles;
CREATE POLICY "profiles_update" ON public.profiles FOR UPDATE
USING (
  id = (SELECT auth.uid())
  OR public.is_saas_admin((SELECT auth.uid()))
  OR (public.is_dealership_owner((SELECT auth.uid())) AND dealership_id = public.get_my_dealership_id())
)
WITH CHECK (
  id = (SELECT auth.uid())
  OR public.is_saas_admin((SELECT auth.uid()))
  OR (public.is_dealership_owner((SELECT auth.uid())) AND dealership_id = public.get_my_dealership_id())
);

DROP POLICY IF EXISTS "profiles_delete" ON public.profiles;
CREATE POLICY "profiles_delete" ON public.profiles FOR DELETE
USING (
  public.is_saas_admin((SELECT auth.uid()))
  OR (public.is_dealership_owner((SELECT auth.uid())) AND dealership_id = public.get_my_dealership_id())
);

DROP POLICY IF EXISTS "profiles_insert" ON public.profiles;
CREATE POLICY "profiles_insert" ON public.profiles FOR INSERT
WITH CHECK (
  public.is_saas_admin((SELECT auth.uid()))
  OR (id = (SELECT auth.uid()) AND dealership_id IS NULL)
  OR (public.is_dealership_owner((SELECT auth.uid())) AND dealership_id = public.get_my_dealership_id())
);

-- 2. user_roles UPDATE: de-recurse (SECURITY DEFINER helpers, no self-subquery)
--    + scope owners to updating ONLY 'agent' rows of their own tenant ----------
DROP POLICY IF EXISTS "user_roles_update" ON public.user_roles;
CREATE POLICY "user_roles_update" ON public.user_roles FOR UPDATE
USING (
  public.is_saas_admin((SELECT auth.uid()))
  OR (
    public.is_dealership_owner((SELECT auth.uid()))
    AND role = 'agent'
    AND public.get_user_dealership_id(user_id) = public.get_my_dealership_id()
  )
)
WITH CHECK (
  public.is_saas_admin((SELECT auth.uid()))
  OR (
    public.is_dealership_owner((SELECT auth.uid()))
    AND role = 'agent'
    AND public.get_user_dealership_id(user_id) = public.get_my_dealership_id()
  )
);

-- 3. saas_admin trigger: ANY touch of a saas_admin row (incl. reassigning
--    user_id of an existing one) is founder-only. Removes the OLD.role=
--    'saas_admin' whitelist that allowed a full-platform takeover. -------------
CREATE OR REPLACE FUNCTION public._gate_saas_admin_role()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.role <> 'saas_admin' AND (TG_OP <> 'UPDATE' OR OLD.role <> 'saas_admin') THEN
    RETURN NEW;
  END IF;
  IF current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NOT NULL AND public._is_founder(auth.uid()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'forbidden: only the Primkron founder can manage the saas_admin role'
    USING ERRCODE = '42501';
END;
$function$;

-- 4. user_roles integrity: the missing unique index. Also repairs
--    grant_saas_admin()'s `ON CONFLICT (user_id, role)` (was raising 42P10).
CREATE UNIQUE INDEX IF NOT EXISTS user_roles_user_id_role_key
  ON public.user_roles(user_id, role);

-- 5. dealerships: block dealer self-write of subscription / lifecycle columns.
--    SECURITY INVOKER so current_user reflects the caller (INV-61). Legit
--    writers (admin RPCs, subscription sync, reconcile cron) run as
--    postgres/service, so current_user is not 'authenticated' -> they pass. ---
CREATE OR REPLACE FUNCTION public._dealerships_block_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO 'public' AS $function$
BEGIN
  IF NEW.is_active            IS NOT DISTINCT FROM OLD.is_active
     AND NEW.status           IS NOT DISTINCT FROM OLD.status
     AND NEW.subscription_status     IS NOT DISTINCT FROM OLD.subscription_status
     AND NEW.subscription_plan       IS NOT DISTINCT FROM OLD.subscription_plan
     AND NEW.subscription_start_date IS NOT DISTINCT FROM OLD.subscription_start_date
     AND NEW.subscription_end_date   IS NOT DISTINCT FROM OLD.subscription_end_date
     AND NEW.settings_approval_status IS NOT DISTINCT FROM OLD.settings_approval_status THEN
    RETURN NEW;
  END IF;
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF public.is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Câmpurile de abonament/activare se modifică doar de către administrator.'
    USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS dealerships_block_privileged_columns ON public.dealerships;
CREATE TRIGGER dealerships_block_privileged_columns
  BEFORE UPDATE ON public.dealerships
  FOR EACH ROW EXECUTE FUNCTION public._dealerships_block_privileged_columns();

-- 6. onboarding_progress: never trust client-supplied total_steps
--    (was forgeable to force is_complete=true without paying). Force = 7. ------
CREATE OR REPLACE FUNCTION public.update_onboarding_progress()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  completed INTEGER := 0;
BEGIN
  NEW.total_steps := 7;  -- authoritative; ignore any client value
  IF NEW.step_company_info   THEN completed := completed + 1; END IF;
  IF NEW.step_fiscal_data    THEN completed := completed + 1; END IF;
  IF NEW.step_branding       THEN completed := completed + 1; END IF;
  IF NEW.step_first_car      THEN completed := completed + 1; END IF;
  IF NEW.step_first_customer THEN completed := completed + 1; END IF;
  IF NEW.step_invite_agent   THEN completed := completed + 1; END IF;
  IF NEW.step_payment_method THEN completed := completed + 1; END IF;
  NEW.completed_steps := completed;
  NEW.is_complete := (completed = NEW.total_steps);
  IF NEW.is_complete AND NEW.completed_at IS NULL THEN NEW.completed_at := NOW(); END IF;
  IF NOT NEW.is_complete THEN NEW.completed_at := NULL; END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;
