-- Vanzari (Sales) audit — V-M27 (HIGH): widen sales create gate
--
-- Closes:
--   V-M27 HIGH — `useCreateSale` previously gated creation on
--                role IN (owner, saas_admin). RLS sales_insert mirrored that
--                via can_manage_users(). Customer / TestDrive / Pipeline
--                allow any authenticated user in the dealership to create.
--                Aligning Sales with the rest of the suite — the role gate
--                is dropped client-side AND server-side.
--
-- Cross-tenancy still enforced: dealership_id must match the caller's
-- profile, dealership must be active, OR caller is saas_admin.

BEGIN;

DROP POLICY IF EXISTS sales_insert ON public.sales;
CREATE POLICY sales_insert ON public.sales
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = sales.dealership_id)
    )
    OR public.is_saas_admin(auth.uid())
  );

COMMIT;
