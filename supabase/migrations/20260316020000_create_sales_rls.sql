-- ============================================================================
-- SALES MODULE: Faza 1 — Row Level Security
-- ============================================================================
-- Funcții existente folosite:
--   get_user_dealership_id(auth.uid()) — returnează dealership_id al userului
--   can_manage_users(auth.uid()) — true pentru owner/saas_admin

-- ============================================================================
-- SALES RLS
-- ============================================================================
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;

-- SELECT: agent vede doar ale lui, admin/owner vede toate din dealership
CREATE POLICY "sales_select" ON public.sales
  FOR SELECT USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND (
      agent_id = auth.uid()
      OR public.can_manage_users(auth.uid())
    )
  );

-- INSERT: doar admin/owner (+ trigger SECURITY DEFINER bypass)
CREATE POLICY "sales_insert" ON public.sales
  FOR INSERT WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- UPDATE (agent): can update own sales, but cannot change agent_id
CREATE POLICY "sales_update_agent" ON public.sales
  FOR UPDATE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND agent_id = auth.uid()
    AND NOT public.can_manage_users(auth.uid())
  )
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND agent_id = auth.uid()
  );

-- UPDATE (admin/owner): can update any sale in their dealership
CREATE POLICY "sales_update_admin" ON public.sales
  FOR UPDATE
  USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  )
  WITH CHECK (
    dealership_id = public.get_user_dealership_id(auth.uid())
  );

-- DELETE: doar admin/owner
CREATE POLICY "sales_delete" ON public.sales
  FOR DELETE USING (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.can_manage_users(auth.uid())
  );

-- ============================================================================
-- SALE PAYMENTS RLS (date financiare sensibile — admin/owner only)
-- Policies verify parent sale belongs to same dealership for cross-tenant safety
-- ============================================================================
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sale_payments_select" ON public.sale_payments
  FOR SELECT USING (
    public.can_manage_users(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id
        AND s.dealership_id = public.get_user_dealership_id(auth.uid())
    )
  );

CREATE POLICY "sale_payments_insert" ON public.sale_payments
  FOR INSERT WITH CHECK (
    public.can_manage_users(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id
        AND s.dealership_id = public.get_user_dealership_id(auth.uid())
    )
  );

CREATE POLICY "sale_payments_update" ON public.sale_payments
  FOR UPDATE USING (
    public.can_manage_users(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id
        AND s.dealership_id = public.get_user_dealership_id(auth.uid())
    )
  );

CREATE POLICY "sale_payments_delete" ON public.sale_payments
  FOR DELETE USING (
    public.can_manage_users(auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id
        AND s.dealership_id = public.get_user_dealership_id(auth.uid())
    )
  );
