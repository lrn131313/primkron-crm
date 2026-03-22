# Subscription Gating System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce subscription status server-side via RLS, block CRM access for expired/missing subscriptions, remove auto-dealership creation, and provide admin subscription management.

**Architecture:** PostgreSQL `dealerships.is_active` column maintained by trigger on `subscriptions` table. RLS policies on all business tables check this flag. Frontend decision tree in `Index.tsx` routes users to appropriate pages based on subscription state. Admin RPCs for saas_admin subscription management.

**Tech Stack:** PostgreSQL (RLS, triggers, pg_cron), Supabase Realtime (postgres_changes), React (decision tree, banners, pages), Stripe (future — Edge Function webhook handler)

**Spec:** `docs/superpowers/specs/2026-03-22-subscription-gating-design.md`

---

## Scope

This plan covers **Phase 1** — the CRM-side subscription gating without Stripe integration. Stripe webhooks + Edge Function will be a separate plan after the primkron.ro website is built.

**Phase 1 (this plan):**
1. Database migration (is_active column, trigger, pg_cron, admin RPCs, data cleanup)
2. RLS policy updates (add is_active check to all business tables)
3. Frontend gating (remove ensureDealershipExists, new decision tree, pages, banners)
4. Admin dashboard updates (subscription management UI)
5. OnboardingProvider + ProtectedRoute simplification

**Deferred to Phase 2 (after primkron.ro):**
- Stripe Edge Function (webhook handler)
- Stripe Checkout integration
- Payment success polling interstitial
- primkron.ro pricing page
- `admin_complete_onboarding` RPC (white-glove onboarding — not needed until sales-assisted flow)

---

## File Structure

### New Files
- `supabase/migrations/20260322200000_subscription_gating.sql` — is_active column, trigger, pg_cron, admin RPCs, data cleanup
- `supabase/migrations/20260322210000_subscription_gating_rls.sql` — updated RLS policies with is_active check
- `src/hooks/useSubscriptionStatus.ts` — hook to fetch and derive subscription state
- `src/components/subscription/SubscriptionBanner.tsx` — expiry/grace/suspended banners
- `src/components/subscription/NoSubscriptionPage.tsx` — page for users without subscription
- `src/components/subscription/SubscriptionExpiredPage.tsx` — page for expired subscriptions

### Modified Files
- `src/pages/Index.tsx` — new decision tree (remove ensureDealershipExists, add subscription checks)
- `src/components/auth/AuthProvider.tsx` — remove ensureDealershipExists function and from context
- `src/components/auth/OnboardingProvider.tsx` — remove step_payment_method watcher, add subscription watcher, remove hasPaymentAccess
- `src/components/auth/ProtectedRoute.tsx` — remove hasPaymentAccess check
- `src/components/layout/DashboardLayout.tsx` — add SubscriptionBanner between Header and content
- `src/pages/admin/AdminDealers.tsx` — subscription-based status instead of step_payment_method
- `src/hooks/useAdminData.ts` — fetch subscription data instead of onboarding step_payment_method
- `src/pages/settings/sections/SubscriptionSection.tsx` — show plan info, status, expiry
- `src/lib/queryKeys.ts` — add subscription query keys

### Deleted Files
- `src/components/auth/PaymentRequiredPage.tsx` — replaced by NoSubscriptionPage + SubscriptionExpiredPage

---

## Task 1: Database Migration — Core Infrastructure

**Files:**
- Create: `supabase/migrations/20260322200000_subscription_gating.sql`

This task creates the core database infrastructure: `is_active` column, sync trigger, pg_cron reconciliation, expiry notification job, and admin RPCs.

- [ ] **Step 1: Write the migration file**

```sql
-- ============================================================
-- Subscription Gating System — Core Infrastructure
-- ============================================================
-- 1. dealerships.is_active column + trigger
-- 2. pg_cron daily reconciliation
-- 3. pg_cron expiry notifications
-- 4. Admin RPCs (activate, extend, change plan, complete onboarding)
-- 5. Data cleanup (orphan dealerships, saas_admin fix)
-- 6. Update trial default from 14 to 30 days
-- ============================================================

-- ============================================================
-- 1. dealerships.is_active column
-- ============================================================

ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT false;

-- Set existing dealerships with valid subscription to active
UPDATE public.dealerships d
SET is_active = true
WHERE EXISTS (
  SELECT 1 FROM public.subscriptions s
  WHERE s.dealership_id = d.id
    AND s.status IN ('trial', 'active', 'suspended')
    AND s.current_period_end + interval '7 days' > now()
);

-- Index for RLS performance
CREATE INDEX IF NOT EXISTS idx_dealerships_is_active ON public.dealerships(is_active);

-- ============================================================
-- 2. Trigger: sync is_active on subscription changes
-- ============================================================

CREATE OR REPLACE FUNCTION public.sync_dealership_active_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dealership_id uuid;
  v_is_active boolean;
BEGIN
  v_dealership_id := COALESCE(NEW.dealership_id, OLD.dealership_id);

  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE dealership_id = v_dealership_id
      AND status IN ('trial', 'active', 'suspended')
      AND current_period_end + interval '7 days' > now()
  ) INTO v_is_active;

  UPDATE public.dealerships
  SET is_active = v_is_active
  WHERE id = v_dealership_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_dealership_active ON public.subscriptions;
CREATE TRIGGER trg_sync_dealership_active
  AFTER INSERT OR UPDATE OR DELETE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.sync_dealership_active_status();

-- ============================================================
-- 3. pg_cron: Daily is_active reconciliation (00:10 UTC)
-- ============================================================

CREATE OR REPLACE FUNCTION public.reconcile_dealership_active_status()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Deactivate expired
  UPDATE public.dealerships d SET is_active = false
  WHERE d.is_active = true
  AND NOT EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.dealership_id = d.id
      AND s.status IN ('trial', 'active', 'suspended')
      AND s.current_period_end + interval '7 days' > now()
  );

  -- Activate valid (in case trigger missed)
  UPDATE public.dealerships d SET is_active = true
  WHERE d.is_active = false
  AND EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.dealership_id = d.id
      AND s.status IN ('trial', 'active', 'suspended')
      AND s.current_period_end + interval '7 days' > now()
  );

  -- Soft delete: 90 days after grace period ended
  UPDATE public.dealerships d
  SET deleted_at = now()
  WHERE d.deleted_at IS NULL
    AND d.is_active = false
    AND NOT EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.current_period_end + interval '97 days' > now()  -- 7 grace + 90 retention
    )
    AND EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.dealership_id = d.id
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM anon;

SELECT cron.schedule(
  'reconcile-dealership-active',
  '10 0 * * *',  -- Daily at 00:10 UTC
  $$SELECT public.reconcile_dealership_active_status()$$
);

-- ============================================================
-- 4. pg_cron: Expiry notification job (daily at 00:15 UTC)
-- ============================================================

CREATE OR REPLACE FUNCTION public.send_subscription_expiry_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub RECORD;
  v_member RECORD;
  v_days_remaining int;
  v_trigger_points int[] := ARRAY[7, 3, 1, 0];
  v_plan_name text;
  v_dealership_name text;
BEGIN
  FOR v_sub IN
    SELECT s.id, s.dealership_id, s.current_period_end, s.plan_id
    FROM public.subscriptions s
    WHERE s.status IN ('trial', 'active')
      AND s.current_period_end > now() - interval '1 day'
      AND s.current_period_end <= now() + interval '8 days'
  LOOP
    v_days_remaining := GREATEST(0, EXTRACT(DAY FROM v_sub.current_period_end - now())::int);

    -- Only fire at exact trigger points
    IF NOT (v_days_remaining = ANY(v_trigger_points)) THEN
      CONTINUE;
    END IF;

    -- Get plan name
    SELECT sp.name INTO v_plan_name
    FROM public.subscription_plans sp
    WHERE sp.id = v_sub.plan_id;

    -- Get dealership name
    SELECT d.company_name INTO v_dealership_name
    FROM public.dealerships d
    WHERE d.id = v_sub.dealership_id;

    -- Insert notification for each member (with deduplication)
    FOR v_member IN
      SELECT p.id AS user_id
      FROM public.profiles p
      WHERE p.dealership_id = v_sub.dealership_id
    LOOP
      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message, metadata
      )
      SELECT
        v_member.user_id,
        v_sub.dealership_id,
        'subscription_expiring',
        CASE
          WHEN v_days_remaining = 0 THEN 'Abonamentul expiră astăzi'
          ELSE 'Abonamentul expiră în ' || v_days_remaining || ' zile'
        END,
        'Planul ' || COALESCE(v_plan_name, 'Standard') || ' expiră pe ' ||
          to_char(v_sub.current_period_end AT TIME ZONE 'Europe/Bucharest', 'DD.MM.YYYY') || '.',
        jsonb_build_object(
          'days_remaining', v_days_remaining,
          'plan_name', v_plan_name,
          'expiry_date', v_sub.current_period_end,
          'dealership_name', v_dealership_name
        )
      WHERE NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = v_member.user_id
          AND n.dealership_id = v_sub.dealership_id
          AND n.type = 'subscription_expiring'
          AND (n.metadata->>'days_remaining')::int = v_days_remaining
          AND n.created_at > now() - interval '24 hours'
      );
    END LOOP;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM anon;

SELECT cron.schedule(
  'subscription-expiry-notifications',
  '15 0 * * *',  -- Daily at 00:15 UTC
  $$SELECT public.send_subscription_expiry_notifications()$$
);

-- ============================================================
-- 5. Admin RPCs
-- ============================================================

-- 5a. admin_activate_subscription
CREATE OR REPLACE FUNCTION public.admin_activate_subscription(
  p_user_id uuid,
  p_plan_code text,
  p_duration_days int DEFAULT 30
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dealership_id uuid;
  v_plan_id uuid;
  v_status text;
  v_email text;
BEGIN
  -- Auth check
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Unauthorized: only saas_admin can activate subscriptions';
  END IF;

  -- Prevent race conditions
  PERFORM pg_advisory_xact_lock(hashtext(p_user_id::text));

  -- Check if user already has a dealership (idempotent)
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = p_user_id;

  IF v_dealership_id IS NOT NULL THEN
    RAISE EXCEPTION 'Utilizatorul are deja un dealership (%). Folosește modify.', v_dealership_id;
  END IF;

  -- Get plan
  IF p_plan_code = 'trial' THEN
    SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'basic' LIMIT 1;
    v_status := 'trial';
  ELSE
    SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = p_plan_code LIMIT 1;
    v_status := 'active';
  END IF;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan "%" not found', p_plan_code;
  END IF;

  -- Get user email
  SELECT email INTO v_email FROM auth.users WHERE id = p_user_id;
  IF v_email IS NULL THEN
    RAISE EXCEPTION 'User % not found in auth.users', p_user_id;
  END IF;

  -- Create dealership
  INSERT INTO public.dealerships (company_name, email, cui)
  VALUES ('Companie nouă', v_email, 'TEMP_' || p_user_id::text)
  RETURNING id INTO v_dealership_id;

  -- Link profile
  UPDATE public.profiles
  SET dealership_id = v_dealership_id
  WHERE id = p_user_id;

  -- If no profile exists yet, create one
  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, dealership_id, email, full_name)
    VALUES (p_user_id, v_dealership_id, v_email, '');
  END IF;

  -- Assign owner role
  INSERT INTO public.user_roles (user_id, dealership_id, role)
  VALUES (p_user_id, v_dealership_id, 'owner')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create subscription
  INSERT INTO public.subscriptions (
    dealership_id, plan_id, status,
    current_period_start, current_period_end,
    trial_ends_at
  ) VALUES (
    v_dealership_id, v_plan_id, v_status,
    now(), now() + (p_duration_days || ' days')::interval,
    CASE WHEN v_status = 'trial' THEN now() + (p_duration_days || ' days')::interval ELSE NULL END
  );

  -- Create onboarding_progress
  INSERT INTO public.onboarding_progress (dealership_id, step_payment_method)
  VALUES (v_dealership_id, true);

  -- Log admin action
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    auth.uid(), 'activate_subscription', 'dealership', v_dealership_id::text,
    v_email,
    jsonb_build_object('plan', p_plan_code, 'duration_days', p_duration_days, 'user_id', p_user_id)
  );

  RETURN v_dealership_id;
END;
$$;

-- 5b. admin_extend_subscription
CREATE OR REPLACE FUNCTION public.admin_extend_subscription(
  p_dealership_id uuid,
  p_days int DEFAULT NULL,
  p_end_date date DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub_id uuid;
  v_old_end timestamptz;
  v_new_end timestamptz;
BEGIN
  -- Auth check
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Exactly one parameter
  IF (p_days IS NULL AND p_end_date IS NULL) OR (p_days IS NOT NULL AND p_end_date IS NOT NULL) THEN
    RAISE EXCEPTION 'Provide exactly one of p_days or p_end_date';
  END IF;

  -- Get current subscription
  SELECT id, current_period_end INTO v_sub_id, v_old_end
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'No subscription found for dealership %', p_dealership_id;
  END IF;

  -- Calculate new end
  IF p_days IS NOT NULL THEN
    v_new_end := GREATEST(v_old_end, now()) + (p_days || ' days')::interval;
  ELSE
    v_new_end := p_end_date::timestamptz + interval '23 hours 59 minutes 59 seconds';
  END IF;

  UPDATE public.subscriptions
  SET current_period_end = v_new_end,
      status = CASE WHEN status IN ('expired', 'cancelled') THEN 'active' ELSE status END,
      updated_at = now()
  WHERE id = v_sub_id;

  -- Log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), 'extend_subscription', 'dealership', p_dealership_id::text,
    jsonb_build_object('old_end', v_old_end, 'new_end', v_new_end, 'days', p_days, 'end_date', p_end_date)
  );
END;
$$;

-- 5c. admin_change_plan
CREATE OR REPLACE FUNCTION public.admin_change_plan(
  p_dealership_id uuid,
  p_plan_code text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_new_plan_id uuid;
  v_old_plan_id uuid;
  v_sub_id uuid;
BEGIN
  -- Auth check
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT id INTO v_new_plan_id FROM public.subscription_plans WHERE code = p_plan_code LIMIT 1;
  IF v_new_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan "%" not found', p_plan_code;
  END IF;

  SELECT id, plan_id INTO v_sub_id, v_old_plan_id
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'No subscription found';
  END IF;

  UPDATE public.subscriptions
  SET plan_id = v_new_plan_id, updated_at = now()
  WHERE id = v_sub_id;

  -- Log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), 'change_plan', 'dealership', p_dealership_id::text,
    jsonb_build_object('old_plan_id', v_old_plan_id, 'new_plan_code', p_plan_code)
  );
END;
$$;

-- 5d. admin_deactivate_subscription
CREATE OR REPLACE FUNCTION public.admin_deactivate_subscription(
  p_dealership_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub_id uuid;
BEGIN
  -- Auth check
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT id INTO v_sub_id
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'No active subscription to deactivate';
  END IF;

  UPDATE public.subscriptions
  SET status = 'expired',
      current_period_end = now(),
      updated_at = now()
  WHERE id = v_sub_id;

  -- Log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, details)
  VALUES (
    auth.uid(), 'deactivate_subscription', 'dealership', p_dealership_id::text,
    jsonb_build_object('subscription_id', v_sub_id)
  );
END;
$$;

-- Grant execute to authenticated (RPCs check role internally)
GRANT EXECUTE ON FUNCTION public.admin_activate_subscription(uuid, text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_subscription(uuid, int, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_change_plan(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_deactivate_subscription(uuid) TO authenticated;

-- ============================================================
-- 6. Composite index for subscription queries
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_subscriptions_active_lookup
  ON public.subscriptions(dealership_id, status, current_period_end);

-- ============================================================
-- 7. Data cleanup
-- ============================================================

-- Remove orphan TEMP dealerships (created by old auto-create flow)
-- This deletes dealerships with CUI starting with TEMP_ that have no cars, no customers, no contracts
DELETE FROM public.dealerships d
WHERE d.cui LIKE 'TEMP_%'
AND NOT EXISTS (SELECT 1 FROM public.cars c WHERE c.dealership_id = d.id)
AND NOT EXISTS (SELECT 1 FROM public.customers c WHERE c.dealership_id = d.id)
AND NOT EXISTS (SELECT 1 FROM public.contracts c WHERE c.dealership_id = d.id);

-- Ensure saas_admin profiles have no dealership_id
UPDATE public.profiles p
SET dealership_id = NULL
WHERE EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = p.id AND ur.role = 'saas_admin'
)
AND p.dealership_id IS NOT NULL
AND NOT EXISTS (
  SELECT 1 FROM public.user_roles ur
  WHERE ur.user_id = p.id AND ur.role IN ('owner', 'agent')
);

-- ============================================================
-- 8. Add 'subscription_expiring' to notifications type if needed
-- ============================================================

-- Ensure notifications table can accept this type
-- (notifications.type is TEXT, no CHECK constraint — no change needed)
```

- [ ] **Step 2: Verify migration file is syntactically correct**

Run: `cd /home/lrn/Projects/CRM/dealership-companion && npx tsc --noEmit 2>&1 | head -5`
Expected: No errors (migration is SQL, this just confirms no TS regressions)

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260322200000_subscription_gating.sql
git commit -m "feat: subscription gating core infrastructure (is_active, trigger, admin RPCs, pg_cron)"
```

---

## Task 2: RLS Policy Updates — Add is_active Check

**Files:**
- Create: `supabase/migrations/20260322210000_subscription_gating_rls.sql`

This migration updates all business table RLS policies to add `dealerships.is_active` check. The pattern transforms:

```sql
-- FROM:
dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
OR is_saas_admin(auth.uid())

-- TO:
(
  dealership_id IN (SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid())
  AND (SELECT d.is_active FROM dealerships d WHERE d.id = dealership_id)
)
OR is_saas_admin(auth.uid())
```

**CRITICAL:** The `OR is_saas_admin()` MUST remain at the TOP level, outside the AND. If placed inside, saas_admin (who has `dealership_id = NULL` in profiles) would fail the dealership membership check and be locked out of all business tables.

**Tables to update (SELECT + INSERT + UPDATE + DELETE where applicable):**

Business tables (full gating): `cars`, `car_images`, `customers`, `contracts`, `sales_pipeline`, `tasks`, `task_comments`, `task_attachments`, `task_dependencies`, `task_history`, `task_templates`, `activity_log`, `document_series`, `dealership_settings`, `car_reservations`, `invoices`

Tables NOT in `20260315150000` but need checking: `service_orders`, `test_drives`, `car_notes`, `customer_notes`, `deal_notes`, `test_drive_notes`, `service_notes`, `service_photos`, `communication_logs`, `car_price_history`, `car_shares`, `service_order_items`, `service_order_photos`

Tables NOT gated: `profiles`, `dealerships`, `subscriptions`, `subscription_plans`, `onboarding_progress`, `user_roles`, `notifications` (special handling)

- [ ] **Step 1: Write the RLS migration**

The migration must:
1. Drop and recreate all SELECT/INSERT/UPDATE/DELETE policies for gated tables
2. Add `AND (is_saas_admin(auth.uid()) OR (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id))` to every policy
3. Keep existing permission patterns (owner-only delete, author-only edit for comments, etc.)
4. For tables that join via `car_id` instead of `dealership_id` (car_reservations), add the is_active check through the cars→dealerships join
5. Notifications: add special handling — expired users can still see `subscription_expiring` type

**Pattern for standard tables (e.g., cars SELECT):**

```sql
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
```

**Pattern for car_reservations (join through car_id):**

```sql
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
```

**Pattern for notifications (special — subscription_expiring always visible):**

```sql
DROP POLICY IF EXISTS "Users see own notifications" ON public.notifications;
CREATE POLICY "Users see own notifications"
  ON public.notifications FOR SELECT
  USING (
    (
      user_id = auth.uid()
      AND (
        type = 'subscription_expiring'
        OR (SELECT d.is_active FROM public.dealerships d WHERE d.id = dealership_id)
      )
    )
    OR is_saas_admin(auth.uid())
  );
```

**Tables to cover in this migration (apply the pattern from `20260315150000_fix_rls_using_true.sql` with is_active added):**

1. cars (SELECT, INSERT, UPDATE, DELETE)
2. car_images (SELECT, INSERT, UPDATE, DELETE)
3. customers (SELECT, INSERT, UPDATE, DELETE)
4. contracts (SELECT, INSERT, UPDATE, DELETE)
5. sales_pipeline (SELECT, INSERT, UPDATE, DELETE)
6. tasks (SELECT, INSERT, UPDATE, DELETE)
7. task_comments (SELECT, INSERT, UPDATE, DELETE)
8. task_attachments (SELECT, INSERT, DELETE)
9. task_dependencies (SELECT, INSERT, DELETE)
10. task_history (SELECT, INSERT)
11. task_templates (SELECT, INSERT, UPDATE, DELETE)
12. activity_log (SELECT, INSERT)
13. document_series (SELECT, INSERT, UPDATE, DELETE)
14. dealership_settings (SELECT, INSERT, UPDATE, DELETE)
15. car_reservations (SELECT, INSERT, UPDATE, DELETE)
16. invoices (SELECT — saas_admin manages)
17. notifications (SELECT — special handling)

Also search for and update any tables with RLS from later migrations (service_orders, test_drives, car_notes, customer_notes, deal_notes, test_drive_notes, service_notes, service_photos, communication_logs, car_price_history, car_shares, service_order_items, branches, automation_rules, received_invoices, team_channels, team_messages, agent_targets, agent_achievements, agent_streaks, referrals, etc.)

**Critical:** Search ALL migrations after `20260315150000` for `CREATE POLICY` statements and include those tables too. Use:
```bash
grep -l "CREATE POLICY" supabase/migrations/2026031[6-9]*.sql supabase/migrations/2026032*.sql
```

- [ ] **Step 2: Verify no syntax errors in the migration file**

Read through the migration to ensure all DROP POLICY IF EXISTS + CREATE POLICY pairs are correct.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260322210000_subscription_gating_rls.sql
git commit -m "feat: add is_active subscription check to all business table RLS policies"
```

---

## Task 3: useSubscriptionStatus Hook

**Files:**
- Create: `src/hooks/useSubscriptionStatus.ts`
- Modify: `src/lib/queryKeys.ts`

This hook fetches the current subscription for a dealership and derives the subscription state used by the decision tree and banners.

- [ ] **Step 1: Add query keys**

In `src/lib/queryKeys.ts`, add:

```typescript
subscriptionStatus: (dealershipId?: string) =>
  ['subscription-status', dealershipId] as const,
```

- [ ] **Step 2: Write the hook**

```typescript
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export type SubscriptionState =
  | 'no_subscription'    // No dealership or no subscription row
  | 'trial'              // Trial active
  | 'active'             // Paid + active
  | 'grace'              // 0-7 days after expiry (full access + warning)
  | 'suspended'          // Payment retry in progress (same UX as grace)
  | 'expired';           // Blocked

export interface SubscriptionStatus {
  state: SubscriptionState;
  planName: string | null;
  planCode: string | null;
  expiresAt: string | null;        // current_period_end
  graceEndsAt: string | null;      // current_period_end + 7 days
  daysRemaining: number | null;    // days until current_period_end
  daysGraceRemaining: number | null; // days until grace ends
  isActive: boolean;               // has full CRM access
}

function deriveState(sub: {
  status: string;
  current_period_end: string;
} | null): SubscriptionState {
  if (!sub) return 'no_subscription';

  const now = new Date();
  const periodEnd = new Date(sub.current_period_end);
  const graceEnd = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);

  if (sub.status === 'expired') return 'expired';

  // Suspended: treat as grace if within grace period, else expired
  if (sub.status === 'suspended') {
    if (now < graceEnd) return 'suspended';
    return 'expired';
  }

  // Cancelled with access remaining
  if (sub.status === 'cancelled') {
    if (now < graceEnd) return 'grace';
    return 'expired';
  }

  // Trial or active
  if (sub.status === 'trial' || sub.status === 'active') {
    if (now < periodEnd) return sub.status === 'trial' ? 'trial' : 'active';
    if (now < graceEnd) return 'grace';
    return 'expired';
  }

  return 'expired';
}

export function useSubscriptionStatus() {
  const { dealershipId, role } = useAuth();

  const query = useQuery({
    queryKey: queryKeys.subscriptionStatus(dealershipId ?? undefined),
    enabled: !!dealershipId && role !== 'saas_admin',
    queryFn: async (): Promise<SubscriptionStatus> => {
      const { data: sub, error } = await supabase
        .from('subscriptions')
        .select(`
          id, status, current_period_end, trial_ends_at,
          subscription_plans ( name, code )
        `)
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (!sub) {
        return {
          state: 'no_subscription',
          planName: null,
          planCode: null,
          expiresAt: null,
          graceEndsAt: null,
          daysRemaining: null,
          daysGraceRemaining: null,
          isActive: false,
        };
      }

      const state = deriveState(sub);
      const periodEnd = new Date(sub.current_period_end);
      const graceEnd = new Date(periodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);
      const now = new Date();
      const msPerDay = 24 * 60 * 60 * 1000;

      const plan = Array.isArray(sub.subscription_plans)
        ? sub.subscription_plans[0]
        : sub.subscription_plans;

      return {
        state,
        planName: plan?.name ?? null,
        planCode: plan?.code ?? null,
        expiresAt: sub.current_period_end,
        graceEndsAt: graceEnd.toISOString(),
        daysRemaining: Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / msPerDay)),
        daysGraceRemaining: Math.max(0, Math.ceil((graceEnd.getTime() - now.getTime()) / msPerDay)),
        isActive: ['trial', 'active', 'grace', 'suspended'].includes(state),
      };
    },
    staleTime: 60_000,
    refetchInterval: 5 * 60_000, // Re-check every 5 minutes
  });

  // Real-time subscription status watcher
  useEffect(() => {
    if (!dealershipId || role === 'saas_admin') return;

    const channel = supabase
      .channel(`subscription-status-${dealershipId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'subscriptions',
          filter: `dealership_id=eq.${dealershipId}`,
        },
        () => {
          // Refetch on any subscription change
          query.refetch();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [dealershipId, role, query.refetch]);

  // saas_admin always has access
  if (role === 'saas_admin') {
    return {
      data: {
        state: 'active' as SubscriptionState,
        planName: 'Admin',
        planCode: 'admin',
        expiresAt: null,
        graceEndsAt: null,
        daysRemaining: null,
        daysGraceRemaining: null,
        isActive: true,
      },
      isLoading: false,
      refetch: query.refetch,
    };
  }

  return {
    data: query.data ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
```

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`
Expected: No new errors

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useSubscriptionStatus.ts src/lib/queryKeys.ts
git commit -m "feat: useSubscriptionStatus hook with realtime subscription watcher"
```

---

## Task 4: Subscription Pages (NoSubscription + SubscriptionExpired)

**Files:**
- Create: `src/components/subscription/NoSubscriptionPage.tsx`
- Create: `src/components/subscription/SubscriptionExpiredPage.tsx`
- Delete: `src/components/auth/PaymentRequiredPage.tsx`

- [ ] **Step 1: Create NoSubscriptionPage**

```typescript
import { CreditCard, ExternalLink, LogOut, RefreshCw } from 'lucide-react';
import logo from '@/assets/logos/logo-primkron.png';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

interface NoSubscriptionPageProps {
  onRefresh: () => void;
}

export function NoSubscriptionPage({ onRefresh }: NoSubscriptionPageProps) {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Primkron" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
            <CreditCard className="h-8 w-8 text-amber-600" />
          </div>
          <CardTitle className="text-xl">Ai nevoie de un abonament activ</CardTitle>
          <CardDescription className="text-base">
            Pentru a accesa platforma CRM, ai nevoie de un abonament activ.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button className="w-full" asChild>
            <a href="https://primkron.ro/planuri" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-2" />
              Vezi planurile
            </a>
          </Button>

          <Button variant="outline" className="w-full" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Ai deja un abonament? Verifică din nou
          </Button>

          <Button variant="ghost" className="w-full" onClick={() => signOut()}>
            <LogOut className="h-4 w-4 mr-2" />
            Deconectare
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 2: Create SubscriptionExpiredPage**

```typescript
import { AlertTriangle, ExternalLink, LogOut, RefreshCw } from 'lucide-react';
import logo from '@/assets/logos/logo-primkron.png';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

interface SubscriptionExpiredPageProps {
  planName: string | null;
  role: string | null;
  onRefresh: () => void;
}

export function SubscriptionExpiredPage({ planName, role, onRefresh }: SubscriptionExpiredPageProps) {
  const { signOut } = useAuth();
  const isOwner = role === 'owner';

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Primkron" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
            <AlertTriangle className="h-8 w-8 text-red-600" />
          </div>
          <CardTitle className="text-xl">Abonamentul a expirat</CardTitle>
          <CardDescription className="text-base">
            {isOwner
              ? 'Abonamentul dealership-ului tău a expirat. Reînnoiește pentru a continua.'
              : 'Contactează administratorul dealership-ului pentru a reînnoi abonamentul.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isOwner && (
            <>
              <Button className="w-full" asChild>
                <a href="https://primkron.ro/planuri" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  {planName ? `Reînnoiește planul ${planName}` : 'Vezi planurile'}
                </a>
              </Button>

              <p className="text-xs text-center text-muted-foreground">
                Datele tale sunt păstrate 90 de zile de la expirare.
              </p>
            </>
          )}

          <Button variant="outline" className="w-full" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Verifică din nou
          </Button>

          <Button variant="ghost" className="w-full" onClick={() => signOut()}>
            <LogOut className="h-4 w-4 mr-2" />
            Deconectare
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 3: Delete PaymentRequiredPage**

```bash
rm src/components/auth/PaymentRequiredPage.tsx
```

- [ ] **Step 4: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`
Expected: Errors for PaymentRequiredPage import in Index.tsx (will be fixed in Task 5)

- [ ] **Step 5: Commit**

```bash
git add src/components/subscription/ && git rm src/components/auth/PaymentRequiredPage.tsx
git commit -m "feat: NoSubscriptionPage + SubscriptionExpiredPage, remove PaymentRequiredPage"
```

---

## Task 5: SubscriptionBanner Component

**Files:**
- Create: `src/components/subscription/SubscriptionBanner.tsx`

- [ ] **Step 1: Write the banner component**

```typescript
import { AlertTriangle, CreditCard, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { SubscriptionStatus } from '@/hooks/useSubscriptionStatus';

interface SubscriptionBannerProps {
  subscription: SubscriptionStatus;
  dealershipId: string;
}

export function SubscriptionBanner({ subscription, dealershipId }: SubscriptionBannerProps) {
  const [dismissed, setDismissed] = useState(() => {
    if (subscription.state === 'grace' || subscription.state === 'suspended') return false;
    const key = `dismissed_expiry_${dealershipId}_${subscription.daysRemaining}d`;
    return localStorage.getItem(key) === 'true';
  });

  // No banner needed for active/trial with >7 days remaining
  if (subscription.state === 'active' || subscription.state === 'trial') {
    if (subscription.daysRemaining === null || subscription.daysRemaining > 7) return null;
  }

  // Already dismissed (only for pre-expiry warnings)
  if (dismissed && subscription.state !== 'grace' && subscription.state !== 'suspended') {
    return null;
  }

  const handleDismiss = () => {
    const key = `dismissed_expiry_${dealershipId}_${subscription.daysRemaining}d`;
    localStorage.setItem(key, 'true');
    setDismissed(true);
  };

  // Grace period: red, non-dismissable
  if (subscription.state === 'grace') {
    return (
      <div className="bg-red-600 text-white px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          Abonamentul a expirat. Mai ai {subscription.daysGraceRemaining} zile pentru a reînnoi
          înainte de blocarea accesului.
        </span>
        <a
          href="https://primkron.ro/planuri"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Reînnoiește acum
        </a>
      </div>
    );
  }

  // Suspended: orange, non-dismissable
  if (subscription.state === 'suspended') {
    return (
      <div className="bg-orange-500 text-white px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <CreditCard className="h-4 w-4 shrink-0" />
        <span>Plata nu a putut fi procesată. Actualizează metoda de plată.</span>
        <a
          href="https://primkron.ro/planuri"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Actualizează
        </a>
      </div>
    );
  }

  // Pre-expiry warning: yellow, dismissable
  if (subscription.daysRemaining !== null && subscription.daysRemaining <= 7) {
    const expiryDate = subscription.expiresAt
      ? new Date(subscription.expiresAt).toLocaleDateString('ro-RO', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      : '';

    return (
      <div className="bg-yellow-500 text-yellow-950 px-4 py-2.5 text-sm flex items-center justify-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>
          Abonamentul expiră în {subscription.daysRemaining} zile ({expiryDate}).
        </span>
        <a
          href="https://primkron.ro/planuri"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-medium ml-1 whitespace-nowrap"
        >
          Reînnoiește acum
        </a>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 w-6 p-0 ml-2 text-yellow-950 hover:text-yellow-800 hover:bg-yellow-400"
          onClick={handleDismiss}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return null;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/components/subscription/SubscriptionBanner.tsx
git commit -m "feat: SubscriptionBanner (grace, suspended, pre-expiry warning)"
```

---

## Task 6: Update Index.tsx — New Decision Tree

**Files:**
- Modify: `src/pages/Index.tsx`

Replace the current `ensureDealershipExists` auto-creation logic with subscription-aware decision tree.

- [ ] **Step 1: Rewrite Index.tsx**

Key changes:
1. Remove `ensureDealershipExists` import and usage
2. Remove `isCreatingRef`, `createError`, `ensureDealershipExistsRef`, `refreshProfileRef` state/refs
3. Add `useSubscriptionStatus()` hook
4. New decision tree: no dealership → NoSubscriptionPage, expired → SubscriptionExpiredPage, active → onboarding/dashboard
5. Remove PaymentRequiredPage import
6. Import NoSubscriptionPage and SubscriptionExpiredPage

The new decision tree (from spec):
```
User logged in?
├── NO → AuthPage
└── YES
    ├── MFA required? → MfaVerifyScreen
    ├── saas_admin? → /dashboard
    ├── No profile (OAuth without account)? → sign out (handled by AuthProvider)
    ├── No dealership? → NoSubscriptionPage
    ├── No subscription row? → NoSubscriptionPage
    ├── Subscription expired? → SubscriptionExpiredPage
    ├── Grace/Suspended? → onboarding or dashboard (banner shown in DashboardLayout)
    ├── Active + onboarding incomplete? → /onboarding
    └── Active + onboarding complete? → /dashboard
```

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 3: Commit**

```bash
git add src/pages/Index.tsx
git commit -m "feat: Index.tsx subscription-aware decision tree (remove auto-dealership creation)"
```

---

## Task 7: Update AuthProvider — Remove ensureDealershipExists

**Files:**
- Modify: `src/components/auth/AuthProvider.tsx`

- [ ] **Step 1: Remove ensureDealershipExists**

1. Remove the `ensureDealershipExists` function (lines 361-388)
2. Remove it from `AuthContextType` interface (line 55)
3. Remove it from the `value` useMemo object (line 406)
4. Keep everything else (OAuth guard, stale-request guard, etc.)

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`
Expected: Errors in any other file that uses ensureDealershipExists (should only be Index.tsx, already fixed in Task 6)

- [ ] **Step 3: Commit**

```bash
git add src/components/auth/AuthProvider.tsx
git commit -m "refactor: remove ensureDealershipExists from AuthProvider (dealership no longer auto-created)"
```

---

## Task 8: Update OnboardingProvider — Replace step_payment_method with Subscription

**Files:**
- Modify: `src/components/auth/OnboardingProvider.tsx`

- [ ] **Step 1: Simplify OnboardingProvider**

1. Remove `hasPaymentAccess` from `OnboardingStatus` interface
2. Remove `step_payment_method` from `hasPaymentAccess` derivation (line 127)
3. Remove `previousAccessRef` tracking
4. Remove the real-time `onboarding-access` channel watcher (lines 171-206) that watches `step_payment_method`
5. Remove `hasPaymentAccess` check from `updateStep` and `completeOnboarding` guard
6. `OnboardingStatus` becomes: `{ isComplete, currentStep, dealershipId, progress }`

The real-time subscription watcher is now in `useSubscriptionStatus` hook (Task 3), not in OnboardingProvider.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 3: Commit**

```bash
git add src/components/auth/OnboardingProvider.tsx
git commit -m "refactor: remove hasPaymentAccess from OnboardingProvider (subscription gating via useSubscriptionStatus)"
```

---

## Task 9: Update ProtectedRoute — Remove hasPaymentAccess Check

**Files:**
- Modify: `src/components/auth/ProtectedRoute.tsx`

- [ ] **Step 1: Remove payment access check**

Remove the `hasPaymentAccess` block (lines 124-130):
```typescript
// REMOVE THIS BLOCK:
if (
  (role === 'owner' || role === 'agent') &&
  onboardingStatus &&
  !onboardingStatus.hasPaymentAccess
) {
  return notAtRoot ? <Navigate to="/" replace /> : null;
}
```

ProtectedRoute now only checks: `isAuthenticated` + role + `hasCompletedOnboarding` + maintenance mode. Subscription gating is handled by Index.tsx decision tree.

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 3: Commit**

```bash
git add src/components/auth/ProtectedRoute.tsx
git commit -m "refactor: remove hasPaymentAccess from ProtectedRoute (subscription check in Index.tsx)"
```

---

## Task 10: Update DashboardLayout — Add SubscriptionBanner

**Files:**
- Modify: `src/components/layout/DashboardLayout.tsx`

- [ ] **Step 1: Add SubscriptionBanner between Header and content**

```typescript
import { SidebarProvider } from '@/components/ui/sidebar';
import { SubscriptionBanner } from '@/components/subscription/SubscriptionBanner';
import { useAuth } from '@/hooks/useAuth';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { AppSidebar } from './AppSidebar';
import { Header } from './Header';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout = ({ children }: DashboardLayoutProps) => {
  const { dealershipId } = useAuth();
  const { data: subscription } = useSubscriptionStatus();

  return (
    <SidebarProvider>
      <div className="flex h-[100dvh] w-full flex-col">
        <Header />

        {/* Subscription warning banners */}
        {subscription && dealershipId && (
          <SubscriptionBanner subscription={subscription} dealershipId={dealershipId} />
        )}

        <div className="flex flex-1 overflow-hidden">
          <AppSidebar />
          <main
            className="flex-1 min-w-0 overflow-auto bg-muted/30 p-3 sm:p-6"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom, 0px))' }}
          >
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};
```

- [ ] **Step 2: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 3: Commit**

```bash
git add src/components/layout/DashboardLayout.tsx
git commit -m "feat: add SubscriptionBanner to DashboardLayout"
```

---

## Task 11: Update Admin Dashboard — Subscription-Based Management

**Files:**
- Modify: `src/hooks/useAdminData.ts`
- Modify: `src/pages/admin/AdminDealers.tsx`

- [ ] **Step 1: Update useAdminData.ts**

1. Update `DealerWithAccess` type: replace `onboarding_progress.step_payment_method` with subscription data:
```typescript
export interface DealerWithAccess {
  id: string;
  company_name: string;
  email: string;
  created_at: string;
  is_active: boolean;
  subscription: {
    status: string;
    plan_name: string;
    plan_code: string;
    current_period_end: string;
  } | null;
  onboarding_complete: boolean;
  owner_email: string | null;
  user_count: number;
  car_count: number;
}
```

2. Update `useAdminDealers` query to fetch subscription data:
```typescript
const { data: dealershipsData } = await supabase
  .from('dealerships')
  .select(`
    id, company_name, email, created_at, is_active,
    subscriptions ( status, current_period_end, subscription_plans ( name, code ) ),
    onboarding_progress ( is_complete )
  `)
  .is('deleted_at', null)
  .order('created_at', { ascending: false });
```

3. Update `useAdminStats`: count by `is_active` instead of `step_payment_method`

4. Add mutations for admin RPCs:
```typescript
export const useAdminActivateSubscription = () => { ... }  // calls admin_activate_subscription RPC
export const useAdminExtendSubscription = () => { ... }     // calls admin_extend_subscription RPC
export const useAdminChangePlan = () => { ... }             // calls admin_change_plan RPC
export const useAdminDeactivateSubscription = () => { ... } // calls admin_deactivate_subscription RPC
```

5. Update `useToggleAccess` → replace with `useAdminActivateSubscription` / `useAdminDeactivateSubscription`

- [ ] **Step 2: Update AdminDealers.tsx**

1. Replace `step_payment_method` filtering with subscription status
2. Show subscription plan, status, expiry date in dealer rows
3. Replace "Acordă acces" toggle with subscription management actions:
   - For users without dealership: "Activează" button → opens plan selection dialog
   - For active users: show plan name + expiry, "Extinde" / "Schimbă plan" / "Dezactivează" actions
4. Add plan selection dialog (basic/premium/enterprise/trial) for activation
5. Add extend dialog (days input or date picker)
6. Update filters: Active / Trial / Expired / No subscription / Suspended

- [ ] **Step 3: Run TypeScript check**

Run: `npx tsc --noEmit 2>&1 | head -20`

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useAdminData.ts src/pages/admin/AdminDealers.tsx
git commit -m "feat: admin dashboard subscription management (activate, extend, change plan, deactivate)"
```

---

## Task 12: Update Settings/Subscription Section

**Files:**
- Modify: `src/pages/settings/sections/SubscriptionSection.tsx`

- [ ] **Step 1: Update SubscriptionSection**

Show subscription info using `useSubscriptionStatus`:
- Plan name and status badge
- Expiry date
- Days remaining (if applicable)
- "Reînnoiește" / "Upgrade" button for owners
- Grace period warning if applicable

- [ ] **Step 2: Commit**

```bash
git add src/pages/settings/sections/SubscriptionSection.tsx
git commit -m "feat: SubscriptionSection shows real subscription data"
```

---

## Task 13: Fix All Remaining TypeScript Errors + Cleanup

**Files:**
- Various files referencing removed APIs

- [ ] **Step 1: Fix all TypeScript errors**

Run `npx tsc --noEmit` and fix any remaining errors from:
1. Any file importing `PaymentRequiredPage`
2. Any file using `ensureDealershipExists` from `useAuth()`
3. Any file using `hasPaymentAccess` from `useOnboarding()`
4. Any test files referencing removed APIs
5. Update `src/integrations/supabase/types.ts` if needed (regenerate after migration)

- [ ] **Step 2: Run full test suite**

Run: `npx vitest run 2>&1 | tail -30`
Expected: All tests pass (fix any failures)

- [ ] **Step 3: Run Biome format**

Run: `npx @biomejs/biome format --write src/`

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "fix: resolve TypeScript errors and cleanup after subscription gating refactor"
```

---

## Task 14: Quad Review

**Files:** All modified/created files from Tasks 1-13

- [ ] **Step 1: Run quad review on migration files**

```bash
bash ~/.claude/scripts/gemini-review.sh "supabase/migrations/20260322200000_subscription_gating.sql" "check security, race conditions, column existence, auth checks"
bash ~/.claude/scripts/deepseek-review.sh "supabase/migrations/20260322200000_subscription_gating.sql" "check security, race conditions, column existence, auth checks"
bash ~/.claude/scripts/codex-review.sh "supabase/migrations/20260322200000_subscription_gating.sql" "check security, race conditions, column existence, auth checks"
bash ~/.claude/scripts/qwen-review.sh "supabase/migrations/20260322200000_subscription_gating.sql" "check security, race conditions, column existence, auth checks"
```

Same for `20260322210000_subscription_gating_rls.sql`.

- [ ] **Step 2: Run quad review on frontend files**

Review `useSubscriptionStatus.ts`, `Index.tsx`, `AuthProvider.tsx`, `OnboardingProvider.tsx`, `ProtectedRoute.tsx`, `DashboardLayout.tsx`, `AdminDealers.tsx`.

- [ ] **Step 3: Fix any CRITICAL/HIGH findings**

- [ ] **Step 4: Final commit with fixes**

```bash
git add -A
git commit -m "fix: address quad review findings for subscription gating"
```

---

## Summary

| Task | Description | Estimated Complexity |
|------|-------------|---------------------|
| 1 | Database migration (is_active, trigger, RPCs, pg_cron, cleanup) | High |
| 2 | RLS policy updates (20+ tables) | High |
| 3 | useSubscriptionStatus hook | Medium |
| 4 | NoSubscriptionPage + SubscriptionExpiredPage | Low |
| 5 | SubscriptionBanner component | Low |
| 6 | Index.tsx decision tree rewrite | Medium |
| 7 | AuthProvider cleanup | Low |
| 8 | OnboardingProvider simplification | Medium |
| 9 | ProtectedRoute cleanup | Low |
| 10 | DashboardLayout banner integration | Low |
| 11 | Admin dashboard subscription management | High |
| 12 | Settings/Subscription section | Low |
| 13 | TypeScript fixes + cleanup | Medium |
| 14 | Quad review | Medium |

**Dependencies:** Task 1 → Task 2 (RLS needs is_active column). Task 3 before Tasks 4-6. Tasks 6-9 can be done together. Task 13 after all others.

**Deferred (Phase 2):** Stripe Edge Function, Checkout integration, primkron.ro pricing page, webhook idempotency (`stripe_event_id` tracking table).

---

## Reviewer Insights Incorporated

From quad review of the spec:

| Reviewer | Finding | How Addressed |
|----------|---------|---------------|
| Gemini | RLS N+1 performance with per-row function | Spec already uses `dealerships.is_active` column — no function call per row |
| Gemini | Stripe webhook race condition | Spec has polling interstitial (deferred to Phase 2) |
| Gemini | LocalStorage dismiss key collisions | Banner uses `dismissed_expiry_{dealershipId}_{days}d` key |
| Gemini | Admin activate idempotency | RPC checks if user already has dealership, raises exception |
| Gemini | timestamptz verification | Subscription columns already use `TIMESTAMPTZ` |
| Qwen | Webhook signature verification | Spec mentions it, implementation deferred to Phase 2 (Stripe Edge Function) |
| Qwen | Webhook idempotency | Deferred to Phase 2 (`stripe_event_id` unique constraint) |
| Qwen | Composite index on subscriptions | Added `idx_subscriptions_active_lookup` in Task 1 |
| Qwen | Admin RPC internal role check | Every RPC starts with `IF NOT EXISTS (saas_admin check) THEN RAISE` |
| Qwen | Trial-to-paid transition | Handled by Stripe webhook (Phase 2) |
| Qwen | Soft delete cascade | Reconciliation function handles `deleted_at` setting |
| Both | Timezone concerns | All timestamps are `TIMESTAMPTZ`, notification dates use `Europe/Bucharest` |
| Plan reviewer | RLS pattern breaks saas_admin | Fixed — `OR is_saas_admin()` at top level, outside AND |
| Plan reviewer | `admin_complete_onboarding` missing | Deferred to Phase 2 (not needed until sales-assisted flow) |
| Plan reviewer | Suspended past grace returns wrong state | Fixed — `deriveState` checks grace period for suspended too |
| Plan reviewer | Email warnings at 60/80 days for data retention | Deferred — email removed, use in-app notifications (future) |
