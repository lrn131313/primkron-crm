-- ============================================================
-- CRITICAL SECURITY FIX: Multi-tenant RLS isolation
-- ============================================================
-- Problem: Many RLS policies lack saas_admin bypass or use
-- get_user_dealership_id() without proper tenant isolation.
-- Some tables missing DELETE policies entirely.
--
-- This migration drops and recreates ALL affected policies
-- to ensure consistent multi-tenant isolation:
--   - owner/agent: access own dealership data only
--   - saas_admin: access all data (platform admin)
--   - Settings mutations: owner + saas_admin only
--
-- Pattern used:
--   dealership_id IN (
--     SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
--   )
--   OR is_saas_admin(auth.uid())
-- ============================================================

-- ============================================================
-- 1. DEALERSHIPS
-- ============================================================

-- SELECT: user sees own dealership, saas_admin sees all
DROP POLICY IF EXISTS "Users see own dealership" ON public.dealerships;
CREATE POLICY "Users see own dealership"
  ON public.dealerships FOR SELECT
  USING (
    id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- INSERT: saas_admin only (or create_owner_dealership via SECURITY DEFINER)
DROP POLICY IF EXISTS "SaaS admins can create dealerships" ON public.dealerships;
CREATE POLICY "SaaS admins can create dealerships"
  ON public.dealerships FOR INSERT
  WITH CHECK (
    is_saas_admin(auth.uid())
  );

-- UPDATE: owner of that dealership or saas_admin
DROP POLICY IF EXISTS "Owners can update dealership settings" ON public.dealerships;
CREATE POLICY "Owners can update dealership settings"
  ON public.dealerships FOR UPDATE
  USING (
    (
      id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- DELETE: saas_admin only
DROP POLICY IF EXISTS "SaaS admins can delete dealerships" ON public.dealerships;
CREATE POLICY "SaaS admins can delete dealerships"
  ON public.dealerships FOR DELETE
  USING (
    is_saas_admin(auth.uid())
  );

-- ============================================================
-- 2. PROFILES
-- ============================================================

-- SELECT: same dealership or saas_admin
DROP POLICY IF EXISTS "Users see own dealership profiles" ON public.profiles;
CREATE POLICY "Users see own dealership profiles"
  ON public.profiles FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- INSERT: owner in same dealership or saas_admin
DROP POLICY IF EXISTS "Owners can add profiles" ON public.profiles;
CREATE POLICY "Owners can add profiles"
  ON public.profiles FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- service-role / trigger context (e.g. create_owner_dealership)
  );

-- UPDATE: own profile, or owner updates team member, or saas_admin
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE
  USING (
    id = auth.uid()
    OR (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- DELETE: owner can remove agents (not self), or saas_admin
DROP POLICY IF EXISTS "Owners can remove profiles" ON public.profiles;
CREATE POLICY "Owners can remove profiles"
  ON public.profiles FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND id != auth.uid()
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 3. CARS
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership cars" ON public.cars;
CREATE POLICY "Users see own dealership cars"
  ON public.cars FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add cars" ON public.cars;
CREATE POLICY "Users can add cars"
  ON public.cars FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update cars" ON public.cars;
CREATE POLICY "Users can update cars"
  ON public.cars FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete cars" ON public.cars;
CREATE POLICY "Owners can delete cars"
  ON public.cars FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 4. CAR_IMAGES
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership car images" ON public.car_images;
CREATE POLICY "Users see own dealership car images"
  ON public.car_images FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add car images" ON public.car_images;
CREATE POLICY "Users can add car images"
  ON public.car_images FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update car images" ON public.car_images;
CREATE POLICY "Users can update car images"
  ON public.car_images FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete car images" ON public.car_images;
CREATE POLICY "Users can delete car images"
  ON public.car_images FOR DELETE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 5. CUSTOMERS
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership customers" ON public.customers;
CREATE POLICY "Users see own dealership customers"
  ON public.customers FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add customers" ON public.customers;
CREATE POLICY "Users can add customers"
  ON public.customers FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update customers" ON public.customers;
CREATE POLICY "Users can update customers"
  ON public.customers FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete customers" ON public.customers;
CREATE POLICY "Owners can delete customers"
  ON public.customers FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 6. CONTRACTS
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership contracts" ON public.contracts;
CREATE POLICY "Users see own dealership contracts"
  ON public.contracts FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create contracts" ON public.contracts;
CREATE POLICY "Users can create contracts"
  ON public.contracts FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update contracts" ON public.contracts;
CREATE POLICY "Users can update contracts"
  ON public.contracts FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete contracts" ON public.contracts;
CREATE POLICY "Owners can delete contracts"
  ON public.contracts FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 7. NOTIFICATIONS
-- ============================================================
-- user_id based (no dealership_id check for SELECT/UPDATE)

DROP POLICY IF EXISTS "Users see own notifications" ON public.notifications;
CREATE POLICY "Users see own notifications"
  ON public.notifications FOR SELECT
  USING (
    user_id = auth.uid()
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  USING (
    user_id = auth.uid()
  );

-- INSERT: triggers run as service role (auth.uid() IS NULL), users create for own dealership
DROP POLICY IF EXISTS "Users create notifications for own dealership" ON public.notifications;
DROP POLICY IF EXISTS "Users and system can create notifications" ON public.notifications;
DROP POLICY IF EXISTS "System can create notifications" ON public.notifications;
CREATE POLICY "Users create notifications for own dealership"
  ON public.notifications FOR INSERT
  WITH CHECK (
    auth.uid() IS NULL  -- trigger / service-role context
    OR user_id = auth.uid()
    OR (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND user_id IN (
        SELECT p.id FROM public.profiles p
        WHERE p.dealership_id IN (SELECT p2.dealership_id FROM public.profiles p2 WHERE p2.id = auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users delete own notifications" ON public.notifications;
CREATE POLICY "Users delete own notifications"
  ON public.notifications FOR DELETE
  USING (
    user_id = auth.uid()
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 8. ACTIVITY_LOG
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership activity" ON public.activity_log;
CREATE POLICY "Users see own dealership activity"
  ON public.activity_log FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can log activity" ON public.activity_log;
CREATE POLICY "Users can log activity"
  ON public.activity_log FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context
  );

-- ============================================================
-- 9. DOCUMENT_SERIES
-- ============================================================

-- SELECT: same dealership or saas_admin
DROP POLICY IF EXISTS "Members can view document series" ON public.document_series;
CREATE POLICY "Members can view document series"
  ON public.document_series FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- INSERT: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can insert document series" ON public.document_series;
CREATE POLICY "Owners can insert document series"
  ON public.document_series FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context (auto-create on dealership insert)
  );

-- UPDATE: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can update document series" ON public.document_series;
CREATE POLICY "Owners can update document series"
  ON public.document_series FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- DELETE: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can delete document series" ON public.document_series;
CREATE POLICY "Owners can delete document series"
  ON public.document_series FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 10. SUBSCRIPTION_PLANS (lookup table)
-- ============================================================

-- SELECT: all authenticated users
DROP POLICY IF EXISTS "Anyone can view active plans" ON public.subscription_plans;
CREATE POLICY "Anyone can view active plans"
  ON public.subscription_plans FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Mutations: saas_admin only (already correct, re-enforce)
DROP POLICY IF EXISTS "SaaS admins manage plans" ON public.subscription_plans;
CREATE POLICY "SaaS admins manage plans"
  ON public.subscription_plans FOR ALL
  USING (is_saas_admin(auth.uid()));

-- ============================================================
-- 11. SUBSCRIPTIONS
-- ============================================================

-- SELECT: own dealership or saas_admin
DROP POLICY IF EXISTS "Dealers see own subscription" ON public.subscriptions;
CREATE POLICY "Dealers see own subscription"
  ON public.subscriptions FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- Mutations: saas_admin only
DROP POLICY IF EXISTS "SaaS admins manage subscriptions" ON public.subscriptions;
CREATE POLICY "SaaS admins manage subscriptions"
  ON public.subscriptions FOR ALL
  USING (is_saas_admin(auth.uid()));

-- ============================================================
-- 12. ONBOARDING_PROGRESS
-- ============================================================

-- SELECT: own dealership or saas_admin
DROP POLICY IF EXISTS "Dealers see own onboarding" ON public.onboarding_progress;
CREATE POLICY "Dealers see own onboarding"
  ON public.onboarding_progress FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- UPDATE: own dealership or saas_admin
DROP POLICY IF EXISTS "Dealers update own onboarding" ON public.onboarding_progress;
DROP POLICY IF EXISTS "Dealers and admin update onboarding" ON public.onboarding_progress;
CREATE POLICY "Dealers update own onboarding"
  ON public.onboarding_progress FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- INSERT: own dealership, saas_admin, or trigger context
DROP POLICY IF EXISTS "System creates onboarding" ON public.onboarding_progress;
DROP POLICY IF EXISTS "Owners and system create onboarding" ON public.onboarding_progress;
CREATE POLICY "System creates onboarding"
  ON public.onboarding_progress FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger / service-role context
  );

-- ============================================================
-- 13. SALES_PIPELINE
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership pipeline" ON public.sales_pipeline;
CREATE POLICY "Users see own dealership pipeline"
  ON public.sales_pipeline FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create deals" ON public.sales_pipeline;
CREATE POLICY "Users can create deals"
  ON public.sales_pipeline FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update deals" ON public.sales_pipeline;
CREATE POLICY "Users can update deals"
  ON public.sales_pipeline FOR UPDATE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete deals" ON public.sales_pipeline;
CREATE POLICY "Owners can delete deals"
  ON public.sales_pipeline FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 14. TASKS
-- ============================================================

DROP POLICY IF EXISTS "Users see own dealership tasks" ON public.tasks;
CREATE POLICY "Users see own dealership tasks"
  ON public.tasks FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create tasks" ON public.tasks;
CREATE POLICY "Users can create tasks"
  ON public.tasks FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users update own tasks" ON public.tasks;
CREATE POLICY "Users update own tasks"
  ON public.tasks FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (
        created_by = auth.uid()
        OR assigned_to = auth.uid()
        OR is_dealership_owner(auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Creators and owners delete tasks" ON public.tasks;
CREATE POLICY "Creators and owners delete tasks"
  ON public.tasks FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (
        created_by = auth.uid()
        OR is_dealership_owner(auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 15. DEALERSHIP_SETTINGS
-- ============================================================

-- SELECT: same dealership (both owner and agent) or saas_admin
DROP POLICY IF EXISTS "Users see own dealership settings" ON public.dealership_settings;
CREATE POLICY "Users see own dealership settings"
  ON public.dealership_settings FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- INSERT: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can create settings" ON public.dealership_settings;
CREATE POLICY "Owners can create settings"
  ON public.dealership_settings FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- UPDATE: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can update settings" ON public.dealership_settings;
CREATE POLICY "Owners can update settings"
  ON public.dealership_settings FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- DELETE: owner only or saas_admin
DROP POLICY IF EXISTS "Owners can delete settings" ON public.dealership_settings;
CREATE POLICY "Owners can delete settings"
  ON public.dealership_settings FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 16. TASK_COMMENTS
-- ============================================================

DROP POLICY IF EXISTS "Users can view comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can view comments in their dealership"
  ON public.task_comments FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can insert comments in their dealership"
  ON public.task_comments FOR INSERT
  WITH CHECK (
    author_id = auth.uid()
    AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can update their own comments" ON public.task_comments;
CREATE POLICY "Users can update their own comments"
  ON public.task_comments FOR UPDATE
  USING (
    author_id = auth.uid()
    AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can delete their own comments in their dealership"
  ON public.task_comments FOR DELETE
  USING (
    author_id = auth.uid()
    AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

-- ============================================================
-- 17. TASK_ATTACHMENTS
-- ============================================================

DROP POLICY IF EXISTS "Users can view attachments in their dealership" ON public.task_attachments;
CREATE POLICY "Users can view attachments in their dealership"
  ON public.task_attachments FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can upload attachments in their dealership" ON public.task_attachments;
CREATE POLICY "Users can upload attachments in their dealership"
  ON public.task_attachments FOR INSERT
  WITH CHECK (
    uploaded_by = auth.uid()
    AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own attachments" ON public.task_attachments;
CREATE POLICY "Users can delete their own attachments"
  ON public.task_attachments FOR DELETE
  USING (
    (
      uploaded_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 18. TASK_DEPENDENCIES
-- ============================================================

DROP POLICY IF EXISTS "Users can view dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can view dependencies in their dealership"
  ON public.task_dependencies FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can manage dependencies in their dealership"
  ON public.task_dependencies FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can delete dependencies in their dealership"
  ON public.task_dependencies FOR DELETE
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 19. TASK_HISTORY
-- ============================================================

DROP POLICY IF EXISTS "Users can view history in their dealership" ON public.task_history;
CREATE POLICY "Users can view history in their dealership"
  ON public.task_history FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "System can insert history" ON public.task_history;
CREATE POLICY "System can insert history"
  ON public.task_history FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context
  );

-- ============================================================
-- 20. TASK_TEMPLATES
-- ============================================================

DROP POLICY IF EXISTS "Users can view templates in their dealership" ON public.task_templates;
CREATE POLICY "Users can view templates in their dealership"
  ON public.task_templates FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create templates in their dealership" ON public.task_templates;
CREATE POLICY "Users can create templates in their dealership"
  ON public.task_templates FOR INSERT
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can update their own templates" ON public.task_templates;
CREATE POLICY "Users can update their own templates"
  ON public.task_templates FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own templates" ON public.task_templates;
CREATE POLICY "Users can delete their own templates"
  ON public.task_templates FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 21. CAR_RESERVATIONS
-- ============================================================
-- Already fixed in 20260315120000 using car_id join pattern.
-- Re-enforce with saas_admin bypass.

DROP POLICY IF EXISTS "Users can view car reservations" ON public.car_reservations;
CREATE POLICY "Users can view car reservations"
  ON public.car_reservations FOR SELECT
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert car reservations" ON public.car_reservations;
CREATE POLICY "Users can insert car reservations"
  ON public.car_reservations FOR INSERT
  WITH CHECK (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    AND (
      customer_id IS NULL
      OR customer_id IN (
        SELECT c.id FROM public.customers c
        WHERE c.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS "Users can update car reservations" ON public.car_reservations;
CREATE POLICY "Users can update car reservations"
  ON public.car_reservations FOR UPDATE
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete car reservations" ON public.car_reservations;
CREATE POLICY "Users can delete car reservations"
  ON public.car_reservations FOR DELETE
  USING (
    car_id IN (
      SELECT ca.id FROM public.cars ca
      WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================
-- 22. INVOICES (if table exists)
-- ============================================================

-- SELECT: own dealership or saas_admin
DROP POLICY IF EXISTS "Dealers see own invoices" ON public.invoices;
CREATE POLICY "Dealers see own invoices"
  ON public.invoices FOR SELECT
  USING (
    dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
    OR is_saas_admin(auth.uid())
  );

-- Mutations: saas_admin only
DROP POLICY IF EXISTS "SaaS admins manage invoices" ON public.invoices;
CREATE POLICY "SaaS admins manage invoices"
  ON public.invoices FOR ALL
  USING (is_saas_admin(auth.uid()));
