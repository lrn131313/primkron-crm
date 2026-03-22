-- ============================================================================
-- Subscription Gating: Core Infrastructure
-- 1. Add dealerships.is_active column + index
-- 2. Backfill existing dealerships with active subscriptions
-- 3. Trigger: sync_dealership_active_status() on subscriptions changes
-- 4. pg_cron: reconcile_dealership_active_status() daily 00:10 UTC (+ 90-day soft delete)
-- 5. pg_cron: send_subscription_expiry_notifications() daily 00:15 UTC (7/3/1/0 days)
-- 6. Admin RPCs: admin_activate_subscription, admin_extend_subscription,
--                admin_change_plan, admin_deactivate_subscription
-- 7. Composite index on subscriptions(dealership_id, status, current_period_end)
-- 8. Data cleanup: orphan TEMP_ dealerships + fix saas_admin dealership_id
-- ============================================================================

-- ============================================================================
-- 1. Add is_active column to dealerships
-- ============================================================================

ALTER TABLE public.dealerships
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_dealerships_is_active
  ON public.dealerships(is_active)
  WHERE deleted_at IS NULL;

-- ============================================================================
-- 2. Backfill: mark dealerships with a live subscription as active
-- ============================================================================

UPDATE public.dealerships d
SET is_active = true
WHERE d.deleted_at IS NULL
  AND EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.dealership_id = d.id
      AND s.status IN ('trial', 'active', 'suspended')
      AND s.current_period_end + INTERVAL '7 days' > now()
  );

-- ============================================================================
-- 3. Trigger: keep is_active in sync with subscriptions table
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_dealership_active_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dealership_id UUID;
  v_old_dealership_id UUID;
  v_has_active    BOOLEAN;
BEGIN
  -- Determine which dealership_id(s) changed
  IF TG_OP = 'DELETE' THEN
    v_dealership_id := OLD.dealership_id;
  ELSE
    v_dealership_id := NEW.dealership_id;
  END IF;

  -- Handle UPDATE that moves subscription to a different dealership
  IF TG_OP = 'UPDATE' AND OLD.dealership_id IS DISTINCT FROM NEW.dealership_id THEN
    v_old_dealership_id := OLD.dealership_id;
  END IF;

  -- Serialize concurrent updates for this dealership
  PERFORM pg_advisory_xact_lock(hashtext('dealership_active:' || v_dealership_id::TEXT));

  -- Recompute: is there any live subscription for this dealership?
  SELECT EXISTS (
    SELECT 1
    FROM public.subscriptions s
    WHERE s.dealership_id = v_dealership_id
      AND s.status IN ('trial', 'active', 'suspended')
      AND s.current_period_end + INTERVAL '7 days' > now()
  ) INTO v_has_active;

  UPDATE public.dealerships
  SET is_active = v_has_active
  WHERE id = v_dealership_id;

  -- If dealership_id was reassigned, also recompute the old dealership
  IF v_old_dealership_id IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext('dealership_active:' || v_old_dealership_id::TEXT));

    SELECT EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = v_old_dealership_id
        AND s.status IN ('trial', 'active', 'suspended')
        AND s.current_period_end + INTERVAL '7 days' > now()
    ) INTO v_has_active;

    UPDATE public.dealerships
    SET is_active = v_has_active
    WHERE id = v_old_dealership_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Drop old trigger if it exists, then recreate
DROP TRIGGER IF EXISTS trg_sync_dealership_active_status ON public.subscriptions;

CREATE TRIGGER trg_sync_dealership_active_status
AFTER INSERT OR UPDATE OR DELETE ON public.subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.sync_dealership_active_status();

-- ============================================================================
-- 4. pg_cron reconciliation function + job
-- Runs daily at 00:10 UTC:
--   a) Deactivate dealerships whose subscription has expired
--   b) Reactivate dealerships that have a valid subscription (drift correction)
--   c) Soft-delete dealerships that have been inactive for >= 90 days
-- ============================================================================

CREATE OR REPLACE FUNCTION public.reconcile_dealership_active_status()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- a) Deactivate dealerships with no live subscription
  UPDATE public.dealerships d
  SET is_active = false
  WHERE d.is_active = true
    AND d.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active')
        AND s.current_period_end > now()
    );

  -- b) Reactivate dealerships that do have a live subscription (drift fix)
  UPDATE public.dealerships d
  SET is_active = true
  WHERE d.is_active = false
    AND d.deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active')
        AND s.current_period_end > now()
    );

  -- c) Soft-delete dealerships that have been inactive for >= 90 days
  --    (subscription expired/cancelled and no live sub since then)
  UPDATE public.dealerships d
  SET deleted_at = now()
  WHERE d.is_active = false
    AND d.deleted_at IS NULL
    AND EXISTS (
      -- Must have at least one subscription that ended > 90 days ago
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('expired', 'cancelled')
        AND s.current_period_end < now() - INTERVAL '90 days'
    )
    AND NOT EXISTS (
      -- No active/trial subscription at any time after the cutoff
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active')
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.reconcile_dealership_active_status() FROM anon;

-- Schedule: daily at 00:10 UTC
SELECT cron.schedule(
  'reconcile-dealership-active-status',
  '10 0 * * *',
  $$SELECT public.reconcile_dealership_active_status()$$
);

-- ============================================================================
-- 5. pg_cron expiry notification function + job
-- Runs daily at 00:15 UTC.
-- Inserts one notification per owner per dealership per days-before-expiry bucket.
-- Deduplication: skips if a matching notification was already sent today.
-- Buckets: 7, 3, 1 days before expiry (warning) and 0 days (expired today).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.send_subscription_expiry_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec         RECORD;
  v_days_left   INTEGER;
  v_title       TEXT;
  v_message     TEXT;
  v_type        TEXT;
  v_today       DATE;
BEGIN
  v_today := CURRENT_DATE;

  -- Iterate over subscriptions that are trial/active and expiring soon or expired today
  FOR v_rec IN
    SELECT
      s.dealership_id,
      d.company_name,
      s.current_period_end,
      -- owner user_id(s) for this dealership
      ur.user_id AS owner_id
    FROM public.subscriptions s
    JOIN public.dealerships d ON d.id = s.dealership_id AND d.deleted_at IS NULL
    JOIN public.user_roles ur ON ur.dealership_id = s.dealership_id AND ur.role = 'owner'
    WHERE s.status IN ('trial', 'active')
      -- Include subscriptions expiring within 7 days or that expired today
      AND s.current_period_end::date BETWEEN v_today AND v_today + INTERVAL '7 days'
  LOOP
    v_days_left := (v_rec.current_period_end::date - v_today)::INTEGER;

    -- Only send notifications for the specific buckets: 7, 3, 1, 0 days
    IF v_days_left NOT IN (7, 3, 1, 0) THEN
      CONTINUE;
    END IF;

    -- Build title and message based on days remaining
    IF v_days_left = 0 THEN
      v_type    := 'subscription_expired';
      v_title   := 'Abonamentul a expirat — ' || v_rec.company_name;
      v_message := 'Abonamentul dealership-ului "' || v_rec.company_name
                   || '" a expirat astăzi. Contactați-ne pentru reînnoire.';
    ELSE
      v_type    := 'subscription_expiring';
      v_title   := 'Abonament expiră în ' || v_days_left::TEXT
                   || CASE WHEN v_days_left = 1 THEN ' zi' ELSE ' zile' END
                   || ' — ' || v_rec.company_name;
      v_message := 'Abonamentul dealership-ului "' || v_rec.company_name
                   || '" expiră în ' || v_days_left::TEXT
                   || CASE WHEN v_days_left = 1 THEN ' zi' ELSE ' zile' END
                   || '. Reînnoiți pentru a evita întreruperea serviciului.';
    END IF;

    -- Deduplicate: skip if a notification of the same type was already sent today for this user+dealership
    IF EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.user_id       = v_rec.owner_id
        AND n.dealership_id = v_rec.dealership_id
        AND n.type::text    = v_type
        AND n.created_at::date = v_today
    ) THEN
      CONTINUE;
    END IF;

    INSERT INTO public.notifications (
      user_id,
      dealership_id,
      type,
      title,
      message,
      action_url,
      related_entity_type,
      related_entity_id
    ) VALUES (
      v_rec.owner_id,
      v_rec.dealership_id,
      v_type::public.notification_type,
      v_title,
      v_message,
      '/settings/plan',
      'subscription',
      NULL
    );
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.send_subscription_expiry_notifications() FROM anon;

-- Schedule: daily at 00:15 UTC
SELECT cron.schedule(
  'subscription-expiry-notifications',
  '15 0 * * *',
  $$SELECT public.send_subscription_expiry_notifications()$$
);

-- ============================================================================
-- 6. Admin RPCs
-- All are SECURITY DEFINER, check saas_admin internally, GRANT to authenticated.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 6a. admin_activate_subscription
--     Creates dealership + subscription + onboarding + owner role atomically.
--     Advisory lock prevents double-creation for the same user.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_activate_subscription(
  p_user_id      UUID,
  p_plan_code    TEXT,
  p_duration_days INTEGER DEFAULT 30
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id      UUID;
  v_plan_id        UUID;
  v_plan_name      TEXT;
  v_dealership_id  UUID;
  v_sub_id         UUID;
  v_profile_email  TEXT;
  v_profile_name   TEXT;
  v_existing_sub   UUID;
  v_temp_cui       TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate activa abonamente.';
  END IF;

  -- Advisory lock: prevent concurrent activations for the same user
  PERFORM pg_advisory_xact_lock(hashtext('activate_sub:' || p_user_id::TEXT));

  -- Validate plan
  SELECT id, name INTO v_plan_id, v_plan_name
  FROM public.subscription_plans
  WHERE code::text = p_plan_code
    AND is_active = true
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inexistent sau inactiv: %', p_plan_code;
  END IF;

  -- Validate duration
  IF p_duration_days < 1 OR p_duration_days > 3650 THEN
    RAISE EXCEPTION 'Durata trebuie să fie între 1 și 3650 de zile.';
  END IF;

  -- Get or determine dealership for this user
  SELECT p.dealership_id, p.email, p.full_name
  INTO v_dealership_id, v_profile_email, v_profile_name
  FROM public.profiles p
  WHERE p.id = p_user_id;

  IF v_profile_email IS NULL THEN
    RAISE EXCEPTION 'Utilizatorul nu există sau nu are profil: %', p_user_id;
  END IF;

  -- Create dealership if missing (should not happen in normal flow, but handles edge cases)
  IF v_dealership_id IS NULL THEN
    v_temp_cui := 'TEMP_' || p_user_id::TEXT;

    -- Check if a TEMP_ dealership already exists for this user (orphan)
    SELECT id INTO v_dealership_id
    FROM public.dealerships
    WHERE cui = v_temp_cui;

    IF v_dealership_id IS NULL THEN
      INSERT INTO public.dealerships (company_name, email, cui, is_active)
      VALUES (COALESCE(NULLIF(v_profile_name, ''), 'Companie nouă'), v_profile_email, v_temp_cui, false)
      RETURNING id INTO v_dealership_id;
    END IF;

    -- Link profile to dealership
    UPDATE public.profiles
    SET dealership_id = v_dealership_id
    WHERE id = p_user_id;

    -- Assign owner role if missing
    INSERT INTO public.user_roles (user_id, dealership_id, role)
    VALUES (p_user_id, v_dealership_id, 'owner')
    ON CONFLICT (user_id, role) DO NOTHING;

    -- Onboarding (trigger creates it, but ensure it exists)
    INSERT INTO public.onboarding_progress (dealership_id)
    VALUES (v_dealership_id)
    ON CONFLICT (dealership_id) DO NOTHING;
  END IF;

  -- Check for existing live subscription
  SELECT id INTO v_existing_sub
  FROM public.subscriptions
  WHERE dealership_id = v_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  LIMIT 1;

  IF v_existing_sub IS NOT NULL THEN
    RAISE EXCEPTION 'Dealership-ul are deja un abonament activ (%). Folosiți admin_extend_subscription sau admin_change_plan.', v_existing_sub;
  END IF;

  -- Expire any stale subscriptions first
  UPDATE public.subscriptions
  SET status = 'expired', updated_at = now()
  WHERE dealership_id = v_dealership_id
    AND status NOT IN ('expired', 'cancelled');

  -- Create the new subscription
  INSERT INTO public.subscriptions (
    dealership_id,
    plan_id,
    status,
    current_period_start,
    current_period_end
  ) VALUES (
    v_dealership_id,
    v_plan_id,
    'active',
    now(),
    now() + (p_duration_days || ' days')::INTERVAL
  )
  RETURNING id INTO v_sub_id;

  -- Note: trigger trg_sync_dealership_active_status automatically sets is_active = true

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'activate_subscription',
    'subscription',
    v_sub_id::TEXT,
    v_plan_name,
    jsonb_build_object(
      'dealership_id', v_dealership_id,
      'user_id', p_user_id,
      'plan_code', p_plan_code,
      'duration_days', p_duration_days
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'dealership_id', v_dealership_id,
    'plan_code', p_plan_code,
    'duration_days', p_duration_days
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_activate_subscription(UUID, TEXT, INTEGER) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.admin_activate_subscription(UUID, TEXT, INTEGER) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6b. admin_extend_subscription
--     Extends an existing subscription by N days or sets an absolute end date.
--     Reactivates if the subscription was expired.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_extend_subscription(
  p_dealership_id UUID,
  p_days          INTEGER DEFAULT NULL,
  p_end_date      TIMESTAMPTZ DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id  UUID;
  v_sub_id     UUID;
  v_new_end    TIMESTAMPTZ;
  v_old_end    TIMESTAMPTZ;
  v_old_status TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate extinde abonamente.';
  END IF;

  -- Validate params
  IF p_days IS NULL AND p_end_date IS NULL THEN
    RAISE EXCEPTION 'Trebuie specificat p_days sau p_end_date.';
  END IF;
  IF p_days IS NOT NULL AND (p_days < 1 OR p_days > 3650) THEN
    RAISE EXCEPTION 'p_days trebuie să fie între 1 și 3650.';
  END IF;
  IF p_end_date IS NOT NULL AND p_end_date < now() THEN
    RAISE EXCEPTION 'p_end_date trebuie să fie în viitor.';
  END IF;

  -- Find the most recent subscription for this dealership
  SELECT id, current_period_end, status
  INTO v_sub_id, v_old_end, v_old_status
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'Dealership-ul nu are niciun abonament.';
  END IF;

  -- Calculate new end date
  IF p_end_date IS NOT NULL THEN
    v_new_end := p_end_date;
  ELSE
    -- Extend from max(now, old_end) to avoid shrinking if already expired
    v_new_end := GREATEST(now(), v_old_end) + (p_days || ' days')::INTERVAL;
  END IF;

  -- Update subscription
  UPDATE public.subscriptions
  SET
    current_period_end = v_new_end,
    status             = 'active',   -- reactivate if expired
    updated_at         = now()
  WHERE id = v_sub_id;

  -- Note: trigger trg_sync_dealership_active_status automatically sets is_active = true

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'extend_subscription',
    'subscription',
    v_sub_id::TEXT,
    p_dealership_id::TEXT,
    jsonb_build_object(
      'dealership_id', p_dealership_id,
      'old_end', v_old_end,
      'new_end', v_new_end,
      'old_status', v_old_status,
      'p_days', p_days,
      'p_end_date', p_end_date
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'new_end', v_new_end,
    'dealership_id', p_dealership_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_extend_subscription(UUID, INTEGER, TIMESTAMPTZ) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.admin_extend_subscription(UUID, INTEGER, TIMESTAMPTZ) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6c. admin_change_plan
--     Changes the plan on the active subscription.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_change_plan(
  p_dealership_id UUID,
  p_plan_code     TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id   UUID;
  v_plan_id     UUID;
  v_plan_name   TEXT;
  v_sub_id      UUID;
  v_old_plan    TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate schimba planul.';
  END IF;

  -- Validate plan
  SELECT id, name INTO v_plan_id, v_plan_name
  FROM public.subscription_plans
  WHERE code::text = p_plan_code
    AND is_active = true
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Plan inexistent sau inactiv: %', p_plan_code;
  END IF;

  -- Find active/suspended subscription
  SELECT s.id, sp.code::text
  INTO v_sub_id, v_old_plan
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.id = s.plan_id
  WHERE s.dealership_id = p_dealership_id
    AND s.status IN ('trial', 'active', 'suspended')
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'Dealership-ul nu are un abonament activ. Folosiți admin_activate_subscription.';
  END IF;

  -- Update plan
  UPDATE public.subscriptions
  SET plan_id    = v_plan_id,
      updated_at = now()
  WHERE id = v_sub_id;

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'change_plan',
    'subscription',
    v_sub_id::TEXT,
    v_plan_name,
    jsonb_build_object(
      'dealership_id', p_dealership_id,
      'old_plan', v_old_plan,
      'new_plan', p_plan_code
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'new_plan', p_plan_code,
    'dealership_id', p_dealership_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_change_plan(UUID, TEXT) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.admin_change_plan(UUID, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6d. admin_deactivate_subscription
--     Sets subscription status to 'expired' and marks dealership inactive.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_deactivate_subscription(
  p_dealership_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id  UUID;
  v_sub_id     UUID;
  v_old_status TEXT;
BEGIN
  -- SECURITY: must be saas_admin
  v_caller_id := auth.uid();
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = v_caller_id AND role = 'saas_admin'
  ) THEN
    RAISE EXCEPTION 'Acces interzis: doar saas_admin poate dezactiva abonamente.';
  END IF;

  -- Find the active/suspended subscription
  SELECT id, status INTO v_sub_id, v_old_status
  FROM public.subscriptions
  WHERE dealership_id = p_dealership_id
    AND status IN ('trial', 'active', 'suspended')
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_sub_id IS NULL THEN
    RAISE EXCEPTION 'Dealership-ul nu are un abonament activ de dezactivat.';
  END IF;

  -- Expire subscription (trigger will automatically set dealerships.is_active = false)
  UPDATE public.subscriptions
  SET status     = 'expired',
      updated_at = now()
  WHERE id = v_sub_id;

  -- Audit log
  INSERT INTO public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  VALUES (
    v_caller_id,
    'deactivate_subscription',
    'subscription',
    v_sub_id::TEXT,
    p_dealership_id::TEXT,
    jsonb_build_object(
      'dealership_id', p_dealership_id,
      'old_status', v_old_status
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub_id,
    'dealership_id', p_dealership_id
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_deactivate_subscription(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.admin_deactivate_subscription(UUID) TO authenticated;

-- ============================================================================
-- 7. Composite index on subscriptions for efficient status+expiry queries
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_subscriptions_dealership_status_end
  ON public.subscriptions(dealership_id, status, current_period_end);

-- Index for notification deduplication in expiry notification job
-- Note: cannot use created_at::date in index (not IMMUTABLE), use plain created_at instead
CREATE INDEX IF NOT EXISTS idx_notifications_expiry_dedup
  ON public.notifications(user_id, dealership_id, type, created_at)
  WHERE type::text IN ('subscription_expiring', 'subscription_expired');

-- ============================================================================
-- 8. Data cleanup
-- ============================================================================

-- 8a. Delete orphan TEMP_ dealerships that have no subscriptions, no users,
--     and have been around for more than 24 hours.
DELETE FROM public.dealerships d
WHERE d.cui LIKE 'TEMP_%'
  AND d.deleted_at IS NULL
  AND d.created_at < now() - INTERVAL '24 hours'
  AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.dealership_id = d.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.dealership_id = d.id
      AND s.status IN ('trial', 'active')
  );

-- 8b. Ensure saas_admin profiles have dealership_id = NULL
--     (they should not be linked to any dealership)
UPDATE public.profiles p
SET dealership_id = NULL
WHERE p.dealership_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = p.id AND ur.role = 'saas_admin'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = p.id AND ur.role IN ('owner', 'agent')
  );
