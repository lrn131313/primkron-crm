-- ============================================================
-- Migration: Fix critical audit issues
-- 1. RLS on dealership_features + feature_definitions
-- 2. contracts.car_id ON DELETE SET NULL
-- 3. contracts.customer_id ON DELETE RESTRICT
-- 4. car_reservations DELETE policy
-- 5. document_series INSERT + DELETE policies
-- ============================================================

-- ============================================================
-- 1. RLS policies for dealership_features
-- ============================================================

ALTER TABLE public.dealership_features ENABLE ROW LEVEL SECURITY;

-- SELECT: dealership members see their own features
DROP POLICY IF EXISTS "Members can view dealership features" ON public.dealership_features;
CREATE POLICY "Members can view dealership features"
  ON public.dealership_features FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- INSERT: same dealership members
DROP POLICY IF EXISTS "Members can insert dealership features" ON public.dealership_features;
CREATE POLICY "Members can insert dealership features"
  ON public.dealership_features FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- UPDATE: same dealership members
DROP POLICY IF EXISTS "Members can update dealership features" ON public.dealership_features;
CREATE POLICY "Members can update dealership features"
  ON public.dealership_features FOR UPDATE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- DELETE: same dealership members
DROP POLICY IF EXISTS "Members can delete dealership features" ON public.dealership_features;
CREATE POLICY "Members can delete dealership features"
  ON public.dealership_features FOR DELETE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- ============================================================
-- 1b. RLS policies for feature_definitions
-- ============================================================

ALTER TABLE public.feature_definitions ENABLE ROW LEVEL SECURITY;

-- SELECT: all authenticated users (lookup table)
DROP POLICY IF EXISTS "Authenticated users can view feature definitions" ON public.feature_definitions;
CREATE POLICY "Authenticated users can view feature definitions"
  ON public.feature_definitions FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- INSERT: saas_admin only
DROP POLICY IF EXISTS "SaaS admins can insert feature definitions" ON public.feature_definitions;
CREATE POLICY "SaaS admins can insert feature definitions"
  ON public.feature_definitions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'saas_admin'
    )
  );

-- UPDATE: saas_admin only
DROP POLICY IF EXISTS "SaaS admins can update feature definitions" ON public.feature_definitions;
CREATE POLICY "SaaS admins can update feature definitions"
  ON public.feature_definitions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'saas_admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'saas_admin'
    )
  );

-- DELETE: saas_admin only
DROP POLICY IF EXISTS "SaaS admins can delete feature definitions" ON public.feature_definitions;
CREATE POLICY "SaaS admins can delete feature definitions"
  ON public.feature_definitions FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles
      WHERE user_id = auth.uid() AND role = 'saas_admin'
    )
  );

-- ============================================================
-- 2. contracts.car_id: CASCADE → SET NULL
--    Also drop NOT NULL since SET NULL requires nullable column
-- ============================================================

DO $$ BEGIN
  -- Drop NOT NULL constraint on car_id (required for SET NULL)
  ALTER TABLE public.contracts ALTER COLUMN car_id DROP NOT NULL;

  -- Drop existing FK
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'contracts_car_id_fkey'
      AND table_name = 'contracts'
      AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.contracts DROP CONSTRAINT contracts_car_id_fkey;
  END IF;

  -- Re-add with ON DELETE SET NULL
  ALTER TABLE public.contracts
    ADD CONSTRAINT contracts_car_id_fkey
    FOREIGN KEY (car_id) REFERENCES public.cars(id)
    ON DELETE SET NULL;
END $$;

-- ============================================================
-- 3. contracts.customer_id: CASCADE → RESTRICT
-- ============================================================

DO $$ BEGIN
  -- Drop existing FK
  IF EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'contracts_customer_id_fkey'
      AND table_name = 'contracts'
      AND table_schema = 'public'
  ) THEN
    ALTER TABLE public.contracts DROP CONSTRAINT contracts_customer_id_fkey;
  END IF;

  -- Re-add with ON DELETE RESTRICT
  ALTER TABLE public.contracts
    ADD CONSTRAINT contracts_customer_id_fkey
    FOREIGN KEY (customer_id) REFERENCES public.customers(id)
    ON DELETE RESTRICT;
END $$;

-- ============================================================
-- 4. car_reservations: add DELETE policy
--    Pattern matches existing SELECT/UPDATE (via customer_id → dealership)
-- ============================================================

DROP POLICY IF EXISTS "Users can delete car reservations" ON public.car_reservations;
CREATE POLICY "Users can delete car reservations"
  ON public.car_reservations FOR DELETE
  USING (
    customer_id IN (
      SELECT c.id FROM public.customers c
      JOIN public.profiles p ON p.dealership_id = c.dealership_id
      WHERE p.id = auth.uid()
    )
  );

-- ============================================================
-- 5. document_series: add INSERT and DELETE policies
--    Pattern matches existing SELECT policy (dealership_id based)
--    INSERT/DELETE restricted to owner/saas_admin (matches UPDATE policy)
-- ============================================================

DROP POLICY IF EXISTS "Owners can insert document series" ON public.document_series;
CREATE POLICY "Owners can insert document series"
  ON public.document_series FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.id = auth.uid() AND ur.role IN ('owner', 'saas_admin')
    )
  );

DROP POLICY IF EXISTS "Owners can delete document series" ON public.document_series;
CREATE POLICY "Owners can delete document series"
  ON public.document_series FOR DELETE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.id = auth.uid() AND ur.role IN ('owner', 'saas_admin')
    )
  );
