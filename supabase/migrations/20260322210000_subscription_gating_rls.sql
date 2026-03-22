-- ============================================================================
-- SUBSCRIPTION GATING: Add is_active check to ALL business table RLS policies
-- ============================================================================
-- When a dealership's subscription expires, dealerships.is_active = false
-- and all business data becomes read/write blocked.
--
-- Pattern:
--   (dealership_id IN (...) AND (SELECT d.is_active FROM dealerships d WHERE d.id = dealership_id))
--   OR is_saas_admin(auth.uid())
--
-- CRITICAL: is_saas_admin() MUST remain at the TOP-level OR — saas_admin has
-- dealership_id = NULL in profiles, so nesting it inside AND would lock them out.
--
-- Tables NOT gated (kept as-is):
--   profiles, dealerships, subscriptions, subscription_plans, onboarding_progress,
--   user_roles, system_settings, admin_audit_log, feature_definitions,
--   dealership_features, onrc_companies, login_history, referral_codes, referrals
-- ============================================================================

BEGIN;

-- ============================================================================
-- Helper: reusable sub-expression for is_active check
-- We inline it everywhere for clarity and to avoid another function call.
-- ============================================================================

-- ============================================================================
-- 1. CARS
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership cars" ON public.cars;
CREATE POLICY "Users see own dealership cars"
  ON public.cars FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add cars" ON public.cars;
CREATE POLICY "Users can add cars"
  ON public.cars FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update cars" ON public.cars;
CREATE POLICY "Users can update cars"
  ON public.cars FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete cars" ON public.cars;
CREATE POLICY "Owners can delete cars"
  ON public.cars FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 2. CAR_IMAGES
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership car images" ON public.car_images;
CREATE POLICY "Users see own dealership car images"
  ON public.car_images FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add car images" ON public.car_images;
CREATE POLICY "Users can add car images"
  ON public.car_images FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update car images" ON public.car_images;
CREATE POLICY "Users can update car images"
  ON public.car_images FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete car images" ON public.car_images;
CREATE POLICY "Users can delete car images"
  ON public.car_images FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 3. CUSTOMERS
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership customers" ON public.customers;
CREATE POLICY "Users see own dealership customers"
  ON public.customers FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can add customers" ON public.customers;
CREATE POLICY "Users can add customers"
  ON public.customers FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update customers" ON public.customers;
CREATE POLICY "Users can update customers"
  ON public.customers FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete customers" ON public.customers;
CREATE POLICY "Owners can delete customers"
  ON public.customers FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 4. CONTRACTS
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership contracts" ON public.contracts;
CREATE POLICY "Users see own dealership contracts"
  ON public.contracts FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create contracts" ON public.contracts;
CREATE POLICY "Users can create contracts"
  ON public.contracts FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update contracts" ON public.contracts;
CREATE POLICY "Users can update contracts"
  ON public.contracts FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete contracts" ON public.contracts;
CREATE POLICY "Owners can delete contracts"
  ON public.contracts FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 5. SALES_PIPELINE
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership pipeline" ON public.sales_pipeline;
CREATE POLICY "Users see own dealership pipeline"
  ON public.sales_pipeline FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create deals" ON public.sales_pipeline;
CREATE POLICY "Users can create deals"
  ON public.sales_pipeline FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update deals" ON public.sales_pipeline;
CREATE POLICY "Users can update deals"
  ON public.sales_pipeline FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete deals" ON public.sales_pipeline;
CREATE POLICY "Owners can delete deals"
  ON public.sales_pipeline FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 6. TASKS
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership tasks" ON public.tasks;
CREATE POLICY "Users see own dealership tasks"
  ON public.tasks FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create tasks" ON public.tasks;
CREATE POLICY "Users can create tasks"
  ON public.tasks FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context (auto_pdi_task etc.)
  );

DROP POLICY IF EXISTS "Users update own tasks" ON public.tasks;
CREATE POLICY "Users update own tasks"
  ON public.tasks FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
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
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND (
        created_by = auth.uid()
        OR is_dealership_owner(auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 7. TASK_COMMENTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can view comments in their dealership"
  ON public.task_comments FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can insert comments in their dealership"
  ON public.task_comments FOR INSERT
  WITH CHECK (
    (
      author_id = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update their own comments" ON public.task_comments;
CREATE POLICY "Users can update their own comments"
  ON public.task_comments FOR UPDATE
  USING (
    (
      author_id = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own comments in their dealership" ON public.task_comments;
CREATE POLICY "Users can delete their own comments in their dealership"
  ON public.task_comments FOR DELETE
  USING (
    (
      author_id = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 8. TASK_ATTACHMENTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view attachments in their dealership" ON public.task_attachments;
CREATE POLICY "Users can view attachments in their dealership"
  ON public.task_attachments FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can upload attachments in their dealership" ON public.task_attachments;
CREATE POLICY "Users can upload attachments in their dealership"
  ON public.task_attachments FOR INSERT
  WITH CHECK (
    (
      uploaded_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete their own attachments" ON public.task_attachments;
CREATE POLICY "Users can delete their own attachments"
  ON public.task_attachments FOR DELETE
  USING (
    (
      uploaded_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 9. TASK_DEPENDENCIES
-- ============================================================================

DROP POLICY IF EXISTS "Users can view dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can view dependencies in their dealership"
  ON public.task_dependencies FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can manage dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can manage dependencies in their dealership"
  ON public.task_dependencies FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete dependencies in their dealership" ON public.task_dependencies;
CREATE POLICY "Users can delete dependencies in their dealership"
  ON public.task_dependencies FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 10. TASK_HISTORY
-- ============================================================================

DROP POLICY IF EXISTS "Users can view history in their dealership" ON public.task_history;
CREATE POLICY "Users can view history in their dealership"
  ON public.task_history FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "System can insert history" ON public.task_history;
CREATE POLICY "System can insert history"
  ON public.task_history FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context
  );

-- ============================================================================
-- 11. TASK_TEMPLATES
-- ============================================================================

DROP POLICY IF EXISTS "Users can view templates in their dealership" ON public.task_templates;
CREATE POLICY "Users can view templates in their dealership"
  ON public.task_templates FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can create templates in their dealership" ON public.task_templates;
CREATE POLICY "Users can create templates in their dealership"
  ON public.task_templates FOR INSERT
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update their own templates" ON public.task_templates;
CREATE POLICY "Users can update their own templates"
  ON public.task_templates FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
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
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 12. ACTIVITY_LOG
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership activity" ON public.activity_log;
CREATE POLICY "Users see own dealership activity"
  ON public.activity_log FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can log activity" ON public.activity_log;
CREATE POLICY "Users can log activity"
  ON public.activity_log FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context
  );

-- ============================================================================
-- 13. DOCUMENT_SERIES
-- ============================================================================

DROP POLICY IF EXISTS "Members can view document series" ON public.document_series;
CREATE POLICY "Members can view document series"
  ON public.document_series FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can insert document series" ON public.document_series;
CREATE POLICY "Owners can insert document series"
  ON public.document_series FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context (auto-create on dealership insert)
  );

DROP POLICY IF EXISTS "Owners can update document series" ON public.document_series;
CREATE POLICY "Owners can update document series"
  ON public.document_series FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete document series" ON public.document_series;
CREATE POLICY "Owners can delete document series"
  ON public.document_series FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 14. DEALERSHIP_SETTINGS
-- ============================================================================

DROP POLICY IF EXISTS "Users see own dealership settings" ON public.dealership_settings;
CREATE POLICY "Users see own dealership settings"
  ON public.dealership_settings FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can create settings" ON public.dealership_settings;
CREATE POLICY "Owners can create settings"
  ON public.dealership_settings FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can update settings" ON public.dealership_settings;
CREATE POLICY "Owners can update settings"
  ON public.dealership_settings FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Owners can delete settings" ON public.dealership_settings;
CREATE POLICY "Owners can delete settings"
  ON public.dealership_settings FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND is_dealership_owner(auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 15. CAR_RESERVATIONS (via car_id join)
-- ============================================================================

DROP POLICY IF EXISTS "Users can view car reservations" ON public.car_reservations;
CREATE POLICY "Users can view car reservations"
  ON public.car_reservations FOR SELECT
  USING (
    (
      car_id IN (
        SELECT ca.id FROM public.cars ca
        WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND EXISTS (
        SELECT 1 FROM public.cars ca
        JOIN public.dealerships d ON d.id = ca.dealership_id
        WHERE ca.id = car_id AND d.is_active = true
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert car reservations" ON public.car_reservations;
CREATE POLICY "Users can insert car reservations"
  ON public.car_reservations FOR INSERT
  WITH CHECK (
    (
      car_id IN (
        SELECT ca.id FROM public.cars ca
        WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND EXISTS (
        SELECT 1 FROM public.cars ca
        JOIN public.dealerships d ON d.id = ca.dealership_id
        WHERE ca.id = car_id AND d.is_active = true
      )
      AND (
        customer_id IS NULL
        OR customer_id IN (
          SELECT c.id FROM public.customers c
          WHERE c.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update car reservations" ON public.car_reservations;
CREATE POLICY "Users can update car reservations"
  ON public.car_reservations FOR UPDATE
  USING (
    (
      car_id IN (
        SELECT ca.id FROM public.cars ca
        WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND EXISTS (
        SELECT 1 FROM public.cars ca
        JOIN public.dealerships d ON d.id = ca.dealership_id
        WHERE ca.id = car_id AND d.is_active = true
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete car reservations" ON public.car_reservations;
CREATE POLICY "Users can delete car reservations"
  ON public.car_reservations FOR DELETE
  USING (
    (
      car_id IN (
        SELECT ca.id FROM public.cars ca
        WHERE ca.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      )
      AND EXISTS (
        SELECT 1 FROM public.cars ca
        JOIN public.dealerships d ON d.id = ca.dealership_id
        WHERE ca.id = car_id AND d.is_active = true
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 16. NOTIFICATIONS (special: subscription_expiring/expired always visible)
-- ============================================================================

DROP POLICY IF EXISTS "Users see own notifications" ON public.notifications;
CREATE POLICY "Users see own notifications"
  ON public.notifications FOR SELECT
  USING (
    (
      user_id = auth.uid()
      AND (
        type::text IN ('subscription_expiring', 'subscription_expired')
        OR (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- UPDATE: user can mark own notifications as read (no is_active check needed)
DROP POLICY IF EXISTS "Users update own notifications" ON public.notifications;
CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  USING (
    user_id = auth.uid()
  );

-- INSERT: triggers (auth.uid() IS NULL) or users for own dealership
DROP POLICY IF EXISTS "Users create notifications for own dealership" ON public.notifications;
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

-- DELETE: user can delete own notifications (no is_active check)
DROP POLICY IF EXISTS "Users delete own notifications" ON public.notifications;
CREATE POLICY "Users delete own notifications"
  ON public.notifications FOR DELETE
  USING (
    user_id = auth.uid()
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 17. SERVICE_ORDERS
-- ============================================================================

DROP POLICY IF EXISTS "service_orders_select" ON public.service_orders;
CREATE POLICY "service_orders_select"
  ON public.service_orders FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_orders_insert" ON public.service_orders;
CREATE POLICY "service_orders_insert"
  ON public.service_orders FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
    OR auth.uid() IS NULL  -- trigger context (auto service order from incident)
  );

DROP POLICY IF EXISTS "service_orders_update" ON public.service_orders;
CREATE POLICY "service_orders_update"
  ON public.service_orders FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_orders_delete" ON public.service_orders;
CREATE POLICY "service_orders_delete"
  ON public.service_orders FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 18. SERVICE_ITEMS (via parent service_order RLS)
-- These rely on service_orders RLS which now checks is_active.
-- Add explicit is_active check for defense-in-depth.
-- ============================================================================

DROP POLICY IF EXISTS "service_items_select" ON public.service_items;
CREATE POLICY "service_items_select"
  ON public.service_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_items.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_items_insert" ON public.service_items;
CREATE POLICY "service_items_insert"
  ON public.service_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_items.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_items_update" ON public.service_items;
CREATE POLICY "service_items_update"
  ON public.service_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_items.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_items_delete" ON public.service_items;
CREATE POLICY "service_items_delete"
  ON public.service_items FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_items.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 19. SERVICE_PARTS (via parent service_order RLS)
-- ============================================================================

DROP POLICY IF EXISTS "service_parts_select" ON public.service_parts;
CREATE POLICY "service_parts_select"
  ON public.service_parts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_parts.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_parts_insert" ON public.service_parts;
CREATE POLICY "service_parts_insert"
  ON public.service_parts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_parts.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_parts_update" ON public.service_parts;
CREATE POLICY "service_parts_update"
  ON public.service_parts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_parts.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "service_parts_delete" ON public.service_parts;
CREATE POLICY "service_parts_delete"
  ON public.service_parts FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.service_orders so
      WHERE so.id = service_parts.service_order_id
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = so.dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 20. TEST_DRIVES
-- ============================================================================

DROP POLICY IF EXISTS "test_drives_select" ON public.test_drives;
CREATE POLICY "test_drives_select"
  ON public.test_drives FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drives_insert" ON public.test_drives;
CREATE POLICY "test_drives_insert"
  ON public.test_drives FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND (created_by = auth.uid() OR created_by IS NULL)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drives_update" ON public.test_drives;
CREATE POLICY "test_drives_update"
  ON public.test_drives FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drives_delete" ON public.test_drives;
CREATE POLICY "test_drives_delete"
  ON public.test_drives FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 21. CAR_NOTES
-- ============================================================================

DROP POLICY IF EXISTS "car_notes_select" ON public.car_notes;
CREATE POLICY "car_notes_select"
  ON public.car_notes FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "car_notes_insert" ON public.car_notes;
CREATE POLICY "car_notes_insert"
  ON public.car_notes FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND created_by = auth.uid()
      AND car_id IN (
        SELECT id FROM public.cars WHERE dealership_id IN (
          SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "car_notes_update" ON public.car_notes;
CREATE POLICY "car_notes_update"
  ON public.car_notes FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "car_notes_delete" ON public.car_notes;
CREATE POLICY "car_notes_delete"
  ON public.car_notes FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 22. CUSTOMER_NOTES
-- ============================================================================

DROP POLICY IF EXISTS "customer_notes_select" ON public.customer_notes;
CREATE POLICY "customer_notes_select"
  ON public.customer_notes FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "customer_notes_insert" ON public.customer_notes;
CREATE POLICY "customer_notes_insert"
  ON public.customer_notes FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND created_by = auth.uid()
      AND customer_id IN (
        SELECT id FROM public.customers WHERE dealership_id IN (
          SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "customer_notes_update" ON public.customer_notes;
CREATE POLICY "customer_notes_update"
  ON public.customer_notes FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "customer_notes_delete" ON public.customer_notes;
CREATE POLICY "customer_notes_delete"
  ON public.customer_notes FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 23. DEAL_NOTES
-- ============================================================================

DROP POLICY IF EXISTS "deal_notes_select" ON public.deal_notes;
CREATE POLICY "deal_notes_select"
  ON public.deal_notes FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "deal_notes_insert" ON public.deal_notes;
CREATE POLICY "deal_notes_insert"
  ON public.deal_notes FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND created_by = auth.uid()
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "deal_notes_update" ON public.deal_notes;
CREATE POLICY "deal_notes_update"
  ON public.deal_notes FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "deal_notes_delete" ON public.deal_notes;
CREATE POLICY "deal_notes_delete"
  ON public.deal_notes FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 24. TEST_DRIVE_NOTES
-- ============================================================================

DROP POLICY IF EXISTS "test_drive_notes_select" ON public.test_drive_notes;
CREATE POLICY "test_drive_notes_select"
  ON public.test_drive_notes FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drive_notes_insert" ON public.test_drive_notes;
CREATE POLICY "test_drive_notes_insert"
  ON public.test_drive_notes FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND created_by = auth.uid()
      AND (
        -- New path: validate via test_drive_id
        test_drive_id IN (
          SELECT id FROM public.test_drives WHERE dealership_id IN (
            SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
          )
        )
        OR
        -- Legacy path: validate via contract_id (for old data)
        contract_id IN (
          SELECT id FROM public.contracts WHERE dealership_id IN (
            SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
          )
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drive_notes_update" ON public.test_drive_notes;
CREATE POLICY "test_drive_notes_update"
  ON public.test_drive_notes FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "test_drive_notes_delete" ON public.test_drive_notes;
CREATE POLICY "test_drive_notes_delete"
  ON public.test_drive_notes FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 25. SERVICE_NOTES
-- ============================================================================

DROP POLICY IF EXISTS service_notes_select ON public.service_notes;
CREATE POLICY service_notes_select ON public.service_notes FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS service_notes_insert ON public.service_notes;
CREATE POLICY service_notes_insert ON public.service_notes FOR INSERT
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS service_notes_update ON public.service_notes;
CREATE POLICY service_notes_update ON public.service_notes FOR UPDATE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      created_by = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS service_notes_delete ON public.service_notes;
CREATE POLICY service_notes_delete ON public.service_notes FOR DELETE
  USING (
    (
      created_by = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 26. SERVICE_PHOTOS
-- ============================================================================

DROP POLICY IF EXISTS "Dealership members can view their service photos" ON public.service_photos;
CREATE POLICY "Dealership members can view their service photos"
  ON public.service_photos FOR SELECT
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Dealership members can insert service photos" ON public.service_photos;
CREATE POLICY "Dealership members can insert service photos"
  ON public.service_photos FOR INSERT
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Dealership members can update service photos" ON public.service_photos;
CREATE POLICY "Dealership members can update service photos"
  ON public.service_photos FOR UPDATE
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Dealership members can delete service photos" ON public.service_photos;
CREATE POLICY "Dealership members can delete service photos"
  ON public.service_photos FOR DELETE
  USING (
    (
      dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 27. SALES
-- ============================================================================

DROP POLICY IF EXISTS "sales_select" ON public.sales;
CREATE POLICY "sales_select"
  ON public.sales FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND (
        agent_id = auth.uid()
        OR public.can_manage_users(auth.uid())
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sales_insert" ON public.sales;
CREATE POLICY "sales_insert"
  ON public.sales FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sales_update_agent" ON public.sales;
CREATE POLICY "sales_update_agent"
  ON public.sales FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND agent_id = auth.uid()
      AND NOT public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND agent_id = auth.uid()
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sales_update_admin" ON public.sales;
CREATE POLICY "sales_update_admin"
  ON public.sales FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sales_delete" ON public.sales;
CREATE POLICY "sales_delete"
  ON public.sales FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 28. SALE_PAYMENTS (via parent sale join)
-- ============================================================================

DROP POLICY IF EXISTS "sale_payments_select" ON public.sale_payments;
CREATE POLICY "sale_payments_select"
  ON public.sale_payments FOR SELECT
  USING (
    (
      EXISTS (
        SELECT 1 FROM public.sales s
        WHERE s.id = sale_payments.sale_id
          AND s.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
          AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
          AND (
            s.agent_id = auth.uid()
            OR public.can_manage_users(auth.uid())
          )
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sale_payments_insert" ON public.sale_payments;
CREATE POLICY "sale_payments_insert"
  ON public.sale_payments FOR INSERT
  WITH CHECK (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
        WHERE s.id = sale_payments.sale_id
          AND s.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
          AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sale_payments_update" ON public.sale_payments;
CREATE POLICY "sale_payments_update"
  ON public.sale_payments FOR UPDATE
  USING (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
        WHERE s.id = sale_payments.sale_id
          AND s.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
          AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "sale_payments_delete" ON public.sale_payments;
CREATE POLICY "sale_payments_delete"
  ON public.sale_payments FOR DELETE
  USING (
    (
      public.can_manage_users(auth.uid())
      AND EXISTS (
        SELECT 1 FROM public.sales s
        WHERE s.id = sale_payments.sale_id
          AND s.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
          AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = s.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 29. COMMUNICATION_LOGS
-- ============================================================================

DROP POLICY IF EXISTS "comm_logs_select" ON public.communication_logs;
CREATE POLICY "comm_logs_select"
  ON public.communication_logs FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "comm_logs_insert" ON public.communication_logs;
CREATE POLICY "comm_logs_insert"
  ON public.communication_logs FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "comm_logs_update" ON public.communication_logs;
CREATE POLICY "comm_logs_update"
  ON public.communication_logs FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "comm_logs_delete" ON public.communication_logs;
CREATE POLICY "comm_logs_delete"
  ON public.communication_logs FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 30. BRANCHES
-- ============================================================================

DROP POLICY IF EXISTS "branches_select" ON public.branches;
CREATE POLICY "branches_select"
  ON public.branches FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "branches_manage" ON public.branches;
CREATE POLICY "branches_manage"
  ON public.branches FOR ALL
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 31. AUTOMATION_RULES
-- ============================================================================

DROP POLICY IF EXISTS "automation_rules_select" ON public.automation_rules;
CREATE POLICY "automation_rules_select"
  ON public.automation_rules FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "automation_rules_manage" ON public.automation_rules;
CREATE POLICY "automation_rules_manage"
  ON public.automation_rules FOR ALL
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 32. RECEIVED_INVOICES
-- ============================================================================

DROP POLICY IF EXISTS "received_invoices_select" ON public.received_invoices;
CREATE POLICY "received_invoices_select"
  ON public.received_invoices FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "received_invoices_insert" ON public.received_invoices;
CREATE POLICY "received_invoices_insert"
  ON public.received_invoices FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "received_invoices_update" ON public.received_invoices;
CREATE POLICY "received_invoices_update"
  ON public.received_invoices FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "received_invoices_delete" ON public.received_invoices;
CREATE POLICY "received_invoices_delete"
  ON public.received_invoices FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 33. CAR_PRICE_HISTORY (SELECT only, INSERT via SECURITY DEFINER trigger)
-- ============================================================================

DROP POLICY IF EXISTS "Users can view price history for own dealership" ON public.car_price_history;
CREATE POLICY "Users can view price history for own dealership"
  ON public.car_price_history FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 34. INVOICES (e-Factura) — both legacy and new policy names
-- ============================================================================

-- Drop both legacy (from fix_rls_using_true) and newer (from create_invoices_efactura)
DROP POLICY IF EXISTS "Dealers see own invoices" ON public.invoices;
DROP POLICY IF EXISTS "SaaS admins manage invoices" ON public.invoices;
DROP POLICY IF EXISTS "invoices_select" ON public.invoices;
DROP POLICY IF EXISTS "invoices_insert" ON public.invoices;
DROP POLICY IF EXISTS "invoices_update" ON public.invoices;
DROP POLICY IF EXISTS "invoices_delete" ON public.invoices;

CREATE POLICY "invoices_select" ON public.invoices
  FOR SELECT USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

CREATE POLICY "invoices_insert" ON public.invoices
  FOR INSERT WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

CREATE POLICY "invoices_update" ON public.invoices
  FOR UPDATE USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

CREATE POLICY "invoices_delete" ON public.invoices
  FOR DELETE USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND public.can_manage_users(auth.uid())
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 35. INVOICE_LINES (via parent invoice join)
-- ============================================================================

DROP POLICY IF EXISTS "invoice_lines_select" ON public.invoice_lines;
CREATE POLICY "invoice_lines_select" ON public.invoice_lines
  FOR SELECT USING (
    (
      EXISTS (SELECT 1 FROM public.invoices i
        WHERE i.id = invoice_lines.invoice_id
        AND i.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = i.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "invoice_lines_manage" ON public.invoice_lines;
CREATE POLICY "invoice_lines_manage" ON public.invoice_lines
  FOR ALL USING (
    (
      EXISTS (SELECT 1 FROM public.invoices i
        WHERE i.id = invoice_lines.invoice_id
        AND i.dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = i.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 36. TEST_DRIVE_INCIDENTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can view incidents in their dealership"
  ON public.test_drive_incidents FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can insert incidents in their dealership"
  ON public.test_drive_incidents FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can update incidents in their dealership"
  ON public.test_drive_incidents FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete incidents in their dealership" ON public.test_drive_incidents;
CREATE POLICY "Users can delete incidents in their dealership"
  ON public.test_drive_incidents FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 37. INCIDENT_ATTACHMENTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view incident attachments in their dealership" ON public.incident_attachments;
CREATE POLICY "Users can view incident attachments in their dealership"
  ON public.incident_attachments FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert incident attachments in their dealership" ON public.incident_attachments;
CREATE POLICY "Users can insert incident attachments in their dealership"
  ON public.incident_attachments FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete incident attachments in their dealership" ON public.incident_attachments;
CREATE POLICY "Users can delete incident attachments in their dealership"
  ON public.incident_attachments FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 38. INTRASTAT_REPORTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view own dealership reports" ON public.intrastat_reports;
CREATE POLICY "Users can view own dealership reports"
  ON public.intrastat_reports FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert own dealership reports" ON public.intrastat_reports;
CREATE POLICY "Users can insert own dealership reports"
  ON public.intrastat_reports FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete own dealership reports" ON public.intrastat_reports;
CREATE POLICY "Users can delete own dealership reports"
  ON public.intrastat_reports FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 39. CAR_RESERVATION_WAITLIST
-- ============================================================================

DROP POLICY IF EXISTS "Users can view waitlist for their dealership" ON public.car_reservation_waitlist;
CREATE POLICY "Users can view waitlist for their dealership"
  ON public.car_reservation_waitlist FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can insert waitlist for their dealership" ON public.car_reservation_waitlist;
CREATE POLICY "Users can insert waitlist for their dealership"
  ON public.car_reservation_waitlist FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can update waitlist for their dealership" ON public.car_reservation_waitlist;
CREATE POLICY "Users can update waitlist for their dealership"
  ON public.car_reservation_waitlist FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete waitlist for their dealership" ON public.car_reservation_waitlist;
CREATE POLICY "Users can delete waitlist for their dealership"
  ON public.car_reservation_waitlist FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 40. TEAM_CHANNELS (membership-based, add is_active via dealership_id)
-- ============================================================================

DROP POLICY IF EXISTS "channel_select" ON public.team_channels;
CREATE POLICY "channel_select"
  ON public.team_channels FOR SELECT
  USING (
    (
      EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_channels.id AND user_id = auth.uid()
      )
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 41. TEAM_MESSAGES (membership-based, add is_active via dealership_id)
-- ============================================================================

DROP POLICY IF EXISTS "message_select" ON public.team_messages;
CREATE POLICY "message_select"
  ON public.team_messages FOR SELECT
  USING (
    (
      deleted_at IS NULL
      AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
      )
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "message_insert" ON public.team_messages;
CREATE POLICY "message_insert"
  ON public.team_messages FOR INSERT
  WITH CHECK (
    (
      sender_id = auth.uid()
      AND dealership_id = (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = team_messages.channel_id AND user_id = auth.uid()
      )
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.team_channels
          WHERE id = team_messages.channel_id AND type = 'announcements'
        )
        OR EXISTS (
          SELECT 1 FROM public.user_roles
          WHERE user_id = auth.uid() AND role IN ('owner', 'saas_admin')
        )
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- message_update: own messages only, WITH CHECK includes dealership membership to prevent cross-tenant
DROP POLICY IF EXISTS "message_update" ON public.team_messages;
CREATE POLICY "message_update"
  ON public.team_messages FOR UPDATE
  USING (
    (
      sender_id = auth.uid()
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  )
  WITH CHECK (
    (
      sender_id = auth.uid()
      AND dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 42. TEAM_CHANNEL_MEMBERS (membership-based)
-- ============================================================================

DROP POLICY IF EXISTS "member_select" ON public.team_channel_members;
CREATE POLICY "member_select"
  ON public.team_channel_members FOR SELECT
  USING (
    (
      (user_id = auth.uid() OR is_channel_member(channel_id))
      AND EXISTS (
        SELECT 1 FROM public.team_channels tc
        WHERE tc.id = channel_id
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = tc.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- member_update_read: only own last_read_message_id
DROP POLICY IF EXISTS "member_update_read" ON public.team_channel_members;
CREATE POLICY "member_update_read"
  ON public.team_channel_members FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ============================================================================
-- 43. TEAM_MESSAGE_MENTIONS
-- ============================================================================

DROP POLICY IF EXISTS "mention_select" ON public.team_message_mentions;
CREATE POLICY "mention_select"
  ON public.team_message_mentions FOR SELECT
  USING (
    (
      EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = m.dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "mention_insert" ON public.team_message_mentions;
CREATE POLICY "mention_insert"
  ON public.team_message_mentions FOR INSERT
  WITH CHECK (
    (
      EXISTS (
        SELECT 1 FROM public.team_messages m
        WHERE m.id = team_message_mentions.message_id
        AND m.sender_id = auth.uid()
        AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = m.dealership_id)
      )
      AND EXISTS (
        SELECT 1 FROM public.team_channel_members
        WHERE channel_id = (
          SELECT channel_id FROM public.team_messages WHERE id = team_message_mentions.message_id
        )
        AND user_id = team_message_mentions.user_id
      )
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 44. CAR_SHARES
-- ============================================================================

DROP POLICY IF EXISTS "cs_select" ON public.car_shares;
CREATE POLICY "cs_select"
  ON public.car_shares FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "cs_insert" ON public.car_shares;
CREATE POLICY "cs_insert"
  ON public.car_shares FOR INSERT
  WITH CHECK (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "cs_update" ON public.car_shares;
CREATE POLICY "cs_update"
  ON public.car_shares FOR UPDATE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

DROP POLICY IF EXISTS "cs_delete" ON public.car_shares;
CREATE POLICY "cs_delete"
  ON public.car_shares FOR DELETE
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 45. CONTRACT_PARTY_SNAPSHOTS
-- ============================================================================

DROP POLICY IF EXISTS "Users can view own dealership snapshots" ON public.contract_party_snapshots;
CREATE POLICY "Users can view own dealership snapshots"
  ON public.contract_party_snapshots FOR ALL
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 46. AGENT_TARGETS (gamification)
-- ============================================================================

DROP POLICY IF EXISTS "Users can view own dealership targets" ON public.agent_targets;
CREATE POLICY "Users can view own dealership targets"
  ON public.agent_targets FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 47. AGENT_ACHIEVEMENTS (gamification)
-- ============================================================================

DROP POLICY IF EXISTS "Users can view own dealership achievements" ON public.agent_achievements;
CREATE POLICY "Users can view own dealership achievements"
  ON public.agent_achievements FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

-- ============================================================================
-- 48. AGENT_STREAKS (gamification)
-- ============================================================================

DROP POLICY IF EXISTS "Users can view own dealership streaks" ON public.agent_streaks;
CREATE POLICY "Users can view own dealership streaks"
  ON public.agent_streaks FOR SELECT
  USING (
    (
      dealership_id IN (SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid())
      AND (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
    )
    OR is_saas_admin(auth.uid())
  );

COMMIT;
