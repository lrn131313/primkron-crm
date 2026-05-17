-- Advisors audit — PERF-2 (multiple_permissive_policies)
--
-- 4 (table, role, action) groups have 2 PERMISSIVE policies each. Postgres
-- already OR-evaluates permissive policies, so merging each pair into ONE
-- policy with `(expr_a) OR (expr_b)` is **access-identical** — it only
-- removes the redundant second policy evaluation per row. auth.uid() stays
-- wrapped (PERF-1) in every merged expression.
--
-- Groups:
--   dealership_features  / public        / SELECT
--   feature_definitions  / public        / SELECT  (one arm is literal TRUE → collapses to TRUE)
--   sales                / authenticated / UPDATE
--   user_roles           / public        / INSERT

-- 1. dealership_features SELECT
DROP POLICY "Dealers see own features" ON public.dealership_features;
DROP POLICY "Members can view dealership features" ON public.dealership_features;
CREATE POLICY "dealership_features_select" ON public.dealership_features
  FOR SELECT TO public
  USING (
    (dealership_id = get_user_dealership_id((SELECT auth.uid())))
    OR is_saas_admin((SELECT auth.uid()))
    OR (dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())))
  );

-- 2. feature_definitions SELECT — "Anyone" arm is literal TRUE, which
--    subsumes the "authenticated" arm. Net access unchanged: everyone.
DROP POLICY "Anyone can view feature definitions" ON public.feature_definitions;
DROP POLICY "Authenticated users can view feature definitions" ON public.feature_definitions;
CREATE POLICY "feature_definitions_select" ON public.feature_definitions
  FOR SELECT TO public
  USING (true);

-- 3. sales UPDATE — admin path OR agent path (each already self-contains
--    the is_saas_admin escape hatch; union preserved verbatim).
DROP POLICY "sales_update_admin" ON public.sales;
DROP POLICY "sales_update_agent" ON public.sales;
CREATE POLICY "sales_update" ON public.sales
  FOR UPDATE TO authenticated
  USING (
    (
      (dealership_id = (SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())))
      AND (SELECT d.is_active FROM dealerships d WHERE d.id = sales.dealership_id)
      AND can_manage_users((SELECT auth.uid()))
    )
    OR (
      (dealership_id = (SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())))
      AND (SELECT d.is_active FROM dealerships d WHERE d.id = sales.dealership_id)
      AND (agent_id = (SELECT auth.uid()))
      AND (NOT can_manage_users((SELECT auth.uid())))
    )
    OR is_saas_admin((SELECT auth.uid()))
  )
  WITH CHECK (
    (
      (dealership_id = (SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())))
      AND (SELECT d.is_active FROM dealerships d WHERE d.id = sales.dealership_id)
      AND can_manage_users((SELECT auth.uid()))
    )
    OR (
      (dealership_id = (SELECT p.dealership_id FROM profiles p WHERE p.id = (SELECT auth.uid())))
      AND (SELECT d.is_active FROM dealerships d WHERE d.id = sales.dealership_id)
      AND (agent_id = (SELECT auth.uid()))
    )
    OR is_saas_admin((SELECT auth.uid()))
  );

-- 4. user_roles INSERT — owner-assigns-agent OR saas-admin (WITH CHECK only).
DROP POLICY "Owners can assign agent roles" ON public.user_roles;
DROP POLICY "SaaS admins can assign roles" ON public.user_roles;
CREATE POLICY "user_roles_insert" ON public.user_roles
  FOR INSERT TO public
  WITH CHECK (
    ((role = 'agent'::app_role) AND is_dealership_owner((SELECT auth.uid())))
    OR is_saas_admin((SELECT auth.uid()))
  );
