-- =====================================================
-- Migration: Add new notification types + auto triggers
-- =====================================================

-- 1. Add new enum values to notification_type
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'itp_expiring';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'rca_expiring';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'new_lead';
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'service_completed';

-- 2. RLS: Allow users to delete their own notifications (for dismiss/X button)
CREATE POLICY "Users delete own notifications"
ON notifications FOR DELETE
USING (user_id = auth.uid());

-- 3. Trigger: Notify assigned agent when a new lead is created
CREATE OR REPLACE FUNCTION notify_new_lead()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer_name TEXT;
BEGIN
  -- Get customer name for the notification message
  SELECT
    CASE
      WHEN c.customer_type = 'business' AND c.company_name IS NOT NULL
        THEN c.company_name
      ELSE COALESCE(c.first_name || ' ' || c.last_name, 'Client necunoscut')
    END INTO v_customer_name
  FROM public.customers c
  WHERE c.id = NEW.customer_id;

  INSERT INTO public.notifications (
    user_id, dealership_id, type, title, message,
    action_url, related_entity_type, related_entity_id
  ) VALUES (
    NEW.assigned_to,
    NEW.dealership_id,
    'new_lead',
    'Lead nou: ' || NEW.deal_name,
    'Un lead nou a fost creat pentru ' || COALESCE(v_customer_name, 'un client') || '.',
    '/pipeline?selected=' || NEW.id,
    'sales_pipeline',
    NEW.id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_lead ON sales_pipeline;
CREATE TRIGGER trg_notify_new_lead
  AFTER INSERT ON sales_pipeline
  FOR EACH ROW
  EXECUTE FUNCTION notify_new_lead();

-- 4. RPC: Check ITP/RCA expiring and create notifications
--    Should be called periodically (e.g., daily via cron/edge function)
CREATE OR REPLACE FUNCTION check_itp_rca_expiring()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_car RECORD;
  v_owner_id UUID;
  v_count INT := 0;
BEGIN
  -- Find cars with ITP or RCA expiring in next 30 days (not sold)
  FOR v_car IN
    SELECT
      c.id,
      c.make,
      c.model,
      c.stock_number,
      c.dealership_id,
      c.itp_expiry_date,
      c.rca_expiry_date
    FROM public.cars c
    WHERE c.deleted_at IS NULL
      AND c.status NOT IN ('sold')
      AND (
        (c.itp_expiry_date IS NOT NULL AND c.itp_expiry_date <= CURRENT_DATE + INTERVAL '30 days')
        OR
        (c.rca_expiry_date IS NOT NULL AND c.rca_expiry_date <= CURRENT_DATE + INTERVAL '30 days')
      )
  LOOP
    -- Get the dealership owner
    SELECT p.id INTO v_owner_id
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    WHERE p.dealership_id = v_car.dealership_id
      AND ur.role = 'owner'
    LIMIT 1;

    IF v_owner_id IS NULL THEN
      CONTINUE;
    END IF;

    -- ITP check
    IF v_car.itp_expiry_date IS NOT NULL
       AND v_car.itp_expiry_date <= CURRENT_DATE + INTERVAL '30 days'
    THEN
      -- Avoid duplicate: only insert if no unread notification exists for same car+type in last 7 days
      IF NOT EXISTS (
        SELECT 1 FROM public.notifications
        WHERE related_entity_id = v_car.id
          AND type = 'itp_expiring'
          AND is_read = false
          AND created_at > NOW() - INTERVAL '7 days'
      ) THEN
        INSERT INTO public.notifications (
          user_id, dealership_id, type, title, message,
          action_url, related_entity_type, related_entity_id
        ) VALUES (
          v_owner_id,
          v_car.dealership_id,
          'itp_expiring',
          CASE
            WHEN v_car.itp_expiry_date < CURRENT_DATE THEN 'ITP expirat - ' || v_car.make || ' ' || v_car.model
            ELSE 'ITP expiră în ' || (v_car.itp_expiry_date - CURRENT_DATE) || ' zile - ' || v_car.make || ' ' || v_car.model
          END,
          'ITP pentru #' || COALESCE(v_car.stock_number, '') || ' ' || v_car.make || ' ' || v_car.model
            || CASE
                 WHEN v_car.itp_expiry_date < CURRENT_DATE THEN ' a expirat pe ' || TO_CHAR(v_car.itp_expiry_date, 'DD.MM.YYYY')
                 ELSE ' expiră pe ' || TO_CHAR(v_car.itp_expiry_date, 'DD.MM.YYYY')
               END
            || '.',
          '/cars?selected=' || v_car.id,
          'car',
          v_car.id
        );
        v_count := v_count + 1;
      END IF;
    END IF;

    -- RCA check
    IF v_car.rca_expiry_date IS NOT NULL
       AND v_car.rca_expiry_date <= CURRENT_DATE + INTERVAL '30 days'
    THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.notifications
        WHERE related_entity_id = v_car.id
          AND type = 'rca_expiring'
          AND is_read = false
          AND created_at > NOW() - INTERVAL '7 days'
      ) THEN
        INSERT INTO public.notifications (
          user_id, dealership_id, type, title, message,
          action_url, related_entity_type, related_entity_id
        ) VALUES (
          v_owner_id,
          v_car.dealership_id,
          'rca_expiring',
          CASE
            WHEN v_car.rca_expiry_date < CURRENT_DATE THEN 'RCA expirat - ' || v_car.make || ' ' || v_car.model
            ELSE 'RCA expiră în ' || (v_car.rca_expiry_date - CURRENT_DATE) || ' zile - ' || v_car.make || ' ' || v_car.model
          END,
          'RCA pentru #' || COALESCE(v_car.stock_number, '') || ' ' || v_car.make || ' ' || v_car.model
            || CASE
                 WHEN v_car.rca_expiry_date < CURRENT_DATE THEN ' a expirat pe ' || TO_CHAR(v_car.rca_expiry_date, 'DD.MM.YYYY')
                 ELSE ' expiră pe ' || TO_CHAR(v_car.rca_expiry_date, 'DD.MM.YYYY')
               END
            || '.',
          '/cars?selected=' || v_car.id,
          'car',
          v_car.id
        );
        v_count := v_count + 1;
      END IF;
    END IF;

  END LOOP;

  RETURN jsonb_build_object('notifications_created', v_count);
END;
$$;
