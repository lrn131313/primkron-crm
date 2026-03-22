-- Fix all notes tables: change created_by FK to ON DELETE SET NULL
-- Problem: if a user is deleted from auth.users, the FK constraint blocks deletion.
-- Solution: allow NULL on created_by + re-add FK with ON DELETE SET NULL.
-- Also fix the profiles FK (used for PostgREST joins) the same way.

-- ============================================================
-- 1. customer_notes
-- ============================================================
DO $$ BEGIN
  -- Allow NULL
  ALTER TABLE public.customer_notes ALTER COLUMN created_by DROP NOT NULL;

  -- Drop auth.users FK
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_notes_created_by_fkey' AND conrelid = 'public.customer_notes'::regclass) THEN
    ALTER TABLE public.customer_notes DROP CONSTRAINT customer_notes_created_by_fkey;
  END IF;

  -- Drop profiles FK
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'customer_notes_created_by_profiles_fkey' AND conrelid = 'public.customer_notes'::regclass) THEN
    ALTER TABLE public.customer_notes DROP CONSTRAINT customer_notes_created_by_profiles_fkey;
  END IF;

  -- Re-add auth.users FK with ON DELETE SET NULL
  ALTER TABLE public.customer_notes
    ADD CONSTRAINT customer_notes_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

  -- Re-add profiles FK with ON DELETE SET NULL
  ALTER TABLE public.customer_notes
    ADD CONSTRAINT customer_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;

-- ============================================================
-- 2. car_notes
-- ============================================================
DO $$ BEGIN
  ALTER TABLE public.car_notes ALTER COLUMN created_by DROP NOT NULL;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'car_notes_created_by_fkey' AND conrelid = 'public.car_notes'::regclass) THEN
    ALTER TABLE public.car_notes DROP CONSTRAINT car_notes_created_by_fkey;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'car_notes_created_by_profiles_fkey' AND conrelid = 'public.car_notes'::regclass) THEN
    ALTER TABLE public.car_notes DROP CONSTRAINT car_notes_created_by_profiles_fkey;
  END IF;

  ALTER TABLE public.car_notes
    ADD CONSTRAINT car_notes_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

  ALTER TABLE public.car_notes
    ADD CONSTRAINT car_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;

-- ============================================================
-- 3. test_drive_notes
-- ============================================================
DO $$ BEGIN
  ALTER TABLE public.test_drive_notes ALTER COLUMN created_by DROP NOT NULL;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'test_drive_notes_created_by_fkey' AND conrelid = 'public.test_drive_notes'::regclass) THEN
    ALTER TABLE public.test_drive_notes DROP CONSTRAINT test_drive_notes_created_by_fkey;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'test_drive_notes_created_by_profiles_fkey' AND conrelid = 'public.test_drive_notes'::regclass) THEN
    ALTER TABLE public.test_drive_notes DROP CONSTRAINT test_drive_notes_created_by_profiles_fkey;
  END IF;

  ALTER TABLE public.test_drive_notes
    ADD CONSTRAINT test_drive_notes_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

  ALTER TABLE public.test_drive_notes
    ADD CONSTRAINT test_drive_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;

-- ============================================================
-- 4. deal_notes
-- ============================================================
DO $$ BEGIN
  ALTER TABLE public.deal_notes ALTER COLUMN created_by DROP NOT NULL;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deal_notes_created_by_fkey' AND conrelid = 'public.deal_notes'::regclass) THEN
    ALTER TABLE public.deal_notes DROP CONSTRAINT deal_notes_created_by_fkey;
  END IF;

  -- deal_notes doesn't have a profiles FK in its migration, but check anyway
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'deal_notes_created_by_profiles_fkey' AND conrelid = 'public.deal_notes'::regclass) THEN
    ALTER TABLE public.deal_notes DROP CONSTRAINT deal_notes_created_by_profiles_fkey;
  END IF;

  ALTER TABLE public.deal_notes
    ADD CONSTRAINT deal_notes_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

  -- Add profiles FK for PostgREST join consistency
  ALTER TABLE public.deal_notes
    ADD CONSTRAINT deal_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;

-- ============================================================
-- 5. service_notes
-- ============================================================
DO $$ BEGIN
  ALTER TABLE public.service_notes ALTER COLUMN created_by DROP NOT NULL;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_notes_created_by_fkey' AND conrelid = 'public.service_notes'::regclass) THEN
    ALTER TABLE public.service_notes DROP CONSTRAINT service_notes_created_by_fkey;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'service_notes_created_by_profiles_fkey' AND conrelid = 'public.service_notes'::regclass) THEN
    ALTER TABLE public.service_notes DROP CONSTRAINT service_notes_created_by_profiles_fkey;
  END IF;

  ALTER TABLE public.service_notes
    ADD CONSTRAINT service_notes_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

  ALTER TABLE public.service_notes
    ADD CONSTRAINT service_notes_created_by_profiles_fkey
    FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
END $$;
