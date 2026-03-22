-- =====================================================
-- AUTOMOTIVE DEALERSHIP CRM - ROW LEVEL SECURITY POLICIES
-- Adapted for schema: profiles + user_roles tables
-- =====================================================

-- =====================================================
-- HELPER FUNCTIONS (Updated to use profiles + user_roles)
-- =====================================================

-- Check if user is dealership owner (uses user_roles table)
CREATE OR REPLACE FUNCTION public.is_dealership_owner(_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'owner')
$$;

-- =====================================================
-- 1. USER_ROLES TABLE POLICIES
-- =====================================================

-- SELECT: Users can see their own roles, SaaS admins see all
CREATE POLICY "Users see own roles"
ON public.user_roles FOR SELECT
USING (
  user_id = auth.uid() 
  OR public.is_saas_admin(auth.uid())
);

-- INSERT: Only SaaS admins can assign roles
CREATE POLICY "SaaS admins can assign roles"
ON public.user_roles FOR INSERT
WITH CHECK (
  public.is_saas_admin(auth.uid())
);

-- DELETE: Only SaaS admins can remove roles
CREATE POLICY "SaaS admins can remove roles"
ON public.user_roles FOR DELETE
USING (
  public.is_saas_admin(auth.uid())
);

-- =====================================================
-- 2. DEALERSHIPS TABLE POLICIES
-- =====================================================

-- SELECT: Users see only their dealership, SaaS admins see all
CREATE POLICY "Users see own dealership"
ON public.dealerships FOR SELECT
USING (
  id = public.get_user_dealership_id(auth.uid())
  OR public.is_saas_admin(auth.uid())
);

-- UPDATE: Only owners can update (pending changes for SaaS approval)
CREATE POLICY "Owners can update dealership settings"
ON public.dealerships FOR UPDATE
USING (
  id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- INSERT: Only SaaS admins can create dealerships
CREATE POLICY "SaaS admins can create dealerships"
ON public.dealerships FOR INSERT
WITH CHECK (
  public.is_saas_admin(auth.uid())
);

-- DELETE: Only SaaS admins can delete dealerships
CREATE POLICY "SaaS admins can delete dealerships"
ON public.dealerships FOR DELETE
USING (
  public.is_saas_admin(auth.uid())
);

-- =====================================================
-- 3. PROFILES TABLE POLICIES
-- =====================================================

-- SELECT: See profiles from own dealership
CREATE POLICY "Users see own dealership profiles"
ON public.profiles FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  OR public.is_saas_admin(auth.uid())
);

-- INSERT: Owners can add agents, SaaS admins can add anyone
CREATE POLICY "Owners can add profiles"
ON public.profiles FOR INSERT
WITH CHECK (
  (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.is_dealership_owner(auth.uid())
  )
  OR public.is_saas_admin(auth.uid())
);

-- UPDATE: Users can update own profile, owners can update any in dealership
CREATE POLICY "Users update own profile"
ON public.profiles FOR UPDATE
USING (
  id = auth.uid()
  OR (
    dealership_id = public.get_user_dealership_id(auth.uid())
    AND public.is_dealership_owner(auth.uid())
  )
  OR public.is_saas_admin(auth.uid())
);

-- DELETE: Only owners can remove agents from their dealership
CREATE POLICY "Owners can remove profiles"
ON public.profiles FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
  AND id != auth.uid() -- Cannot delete yourself
);

-- =====================================================
-- 4. CARS TABLE POLICIES
-- =====================================================

-- SELECT: See cars from own dealership
CREATE POLICY "Users see own dealership cars"
ON public.cars FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  OR public.is_saas_admin(auth.uid())
);

-- INSERT: All dealership users can add cars
CREATE POLICY "Users can add cars"
ON public.cars FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: All dealership users can update cars
CREATE POLICY "Users can update cars"
ON public.cars FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- DELETE: Only owners can delete cars
CREATE POLICY "Owners can delete cars"
ON public.cars FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- 5. CAR_IMAGES TABLE POLICIES
-- =====================================================

-- SELECT: See images from own dealership
CREATE POLICY "Users see own dealership car images"
ON public.car_images FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: All dealership users can add images
CREATE POLICY "Users can add car images"
ON public.car_images FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: All dealership users can update images
CREATE POLICY "Users can update car images"
ON public.car_images FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- DELETE: All dealership users can delete images
CREATE POLICY "Users can delete car images"
ON public.car_images FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- =====================================================
-- 6. CUSTOMERS TABLE POLICIES
-- =====================================================

-- SELECT: See customers from own dealership
CREATE POLICY "Users see own dealership customers"
ON public.customers FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: All dealership users can add customers
CREATE POLICY "Users can add customers"
ON public.customers FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: All dealership users can update customers
CREATE POLICY "Users can update customers"
ON public.customers FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- DELETE: Only owners can delete customers
CREATE POLICY "Owners can delete customers"
ON public.customers FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- 7. TASKS TABLE POLICIES
-- =====================================================

-- SELECT: See tasks from own dealership
CREATE POLICY "Users see own dealership tasks"
ON public.tasks FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: All dealership users can create tasks
CREATE POLICY "Users can create tasks"
ON public.tasks FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: Users can update tasks they created or are assigned to
CREATE POLICY "Users update own tasks"
ON public.tasks FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND (
    created_by = auth.uid() 
    OR assigned_to = auth.uid() 
    OR public.is_dealership_owner(auth.uid())
  )
);

-- DELETE: Only creators or owners can delete tasks
CREATE POLICY "Creators and owners delete tasks"
ON public.tasks FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND (
    created_by = auth.uid() 
    OR public.is_dealership_owner(auth.uid())
  )
);

-- =====================================================
-- 8. SALES_PIPELINE TABLE POLICIES
-- =====================================================

-- SELECT: See pipeline from own dealership
CREATE POLICY "Users see own dealership pipeline"
ON public.sales_pipeline FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: All dealership users can create deals
CREATE POLICY "Users can create deals"
ON public.sales_pipeline FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: All dealership users can update deals
CREATE POLICY "Users can update deals"
ON public.sales_pipeline FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- DELETE: Only owners can delete deals
CREATE POLICY "Owners can delete deals"
ON public.sales_pipeline FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- 9. CONTRACTS TABLE POLICIES
-- =====================================================

-- SELECT: See contracts from own dealership
CREATE POLICY "Users see own dealership contracts"
ON public.contracts FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: All dealership users can create contracts
CREATE POLICY "Users can create contracts"
ON public.contracts FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- UPDATE: All dealership users can update contracts
CREATE POLICY "Users can update contracts"
ON public.contracts FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- DELETE: Only owners can delete contracts
CREATE POLICY "Owners can delete contracts"
ON public.contracts FOR DELETE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- 10. DEALERSHIP_SETTINGS TABLE POLICIES
-- =====================================================

-- SELECT: See own dealership settings
CREATE POLICY "Users see own dealership settings"
ON public.dealership_settings FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
);

-- INSERT: Only owners can create settings
CREATE POLICY "Owners can create settings"
ON public.dealership_settings FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- UPDATE: Only owners can update settings
CREATE POLICY "Owners can update settings"
ON public.dealership_settings FOR UPDATE
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  AND public.is_dealership_owner(auth.uid())
);

-- =====================================================
-- 11. ACTIVITY_LOG TABLE POLICIES
-- =====================================================

-- SELECT: See activity from own dealership
CREATE POLICY "Users see own dealership activity"
ON public.activity_log FOR SELECT
USING (
  dealership_id = public.get_user_dealership_id(auth.uid())
  OR public.is_saas_admin(auth.uid())
);

-- INSERT: All dealership users can create activity logs
CREATE POLICY "Users can log activity"
ON public.activity_log FOR INSERT
WITH CHECK (
  dealership_id = public.get_user_dealership_id(auth.uid())
  OR public.is_saas_admin(auth.uid())
);

-- No UPDATE/DELETE policies - audit trail is immutable