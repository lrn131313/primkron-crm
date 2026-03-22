-- =====================================================
-- Fix: Notification system improvements
-- 1. Add test_drive_scheduled enum + fix test drive trigger
-- 2. Add service_completed trigger
-- 3. Fix ITP/RCA action_url to use /cars/{id}
-- 4. Drop conflicting CHECK constraint
-- 5. Fix existing notifications with wrong action_urls
-- =====================================================

-- 0. Drop the incomplete CHECK constraint (enum type already enforces valid values)
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

-- 1. Add test_drive_scheduled notification type
ALTER TYPE notification_type ADD VALUE IF NOT EXISTS 'test_drive_scheduled';

-- 1b. Fix test drive notification trigger: proper type + individual URL
CREATE OR REPLACE FUNCTION public.notify_test_drive_scheduled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_info TEXT;
  v_customer_name TEXT;
BEGIN
  IF NEW.document_type = 'test_drive' AND NEW.test_drive_date IS NOT NULL THEN
    SELECT make || ' ' || model INTO v_car_info
    FROM public.cars WHERE id = NEW.car_id;

    SELECT COALESCE(
      NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
      company_name,
      'Client'
    ) INTO v_customer_name
    FROM public.customers WHERE id = NEW.customer_id;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_id, related_entity_type
    ) VALUES (
      NEW.created_by,
      NEW.dealership_id,
      'test_drive_scheduled',
      'Test drive programat',
      'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
      '/test-drives/' || NEW.id,
      NEW.id,
      'contract'
    );
  END IF;
  RETURN NEW;
END;
$$;

-- 1c. Fix existing test drive notifications: type + action_url
UPDATE public.notifications
SET type = 'test_drive_scheduled',
    action_url = '/test-drives/' || related_entity_id
WHERE related_entity_type = 'contract'
  AND type = 'system'
  AND title = 'Test drive programat';

-- 2. Create trigger for service_completed notifications
CREATE OR REPLACE FUNCTION public.notify_service_completed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner_id UUID;
  v_car_label TEXT;
  v_customer_name TEXT;
BEGIN
  -- Only fire when status changes TO 'completed'
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status != 'completed') THEN
    -- Get dealership owner
    SELECT p.id INTO v_owner_id
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    WHERE p.dealership_id = NEW.dealership_id
      AND ur.role = 'owner'
    LIMIT 1;

    IF v_owner_id IS NULL THEN
      RETURN NEW;
    END IF;

    -- Get car label
    SELECT c.make || ' ' || c.model INTO v_car_label
    FROM public.cars c WHERE c.id = NEW.car_id;

    -- Get customer name
    SELECT
      CASE
        WHEN cu.customer_type = 'business' AND cu.company_name IS NOT NULL
          THEN cu.company_name
        ELSE COALESCE(cu.first_name || ' ' || cu.last_name, 'Client necunoscut')
      END INTO v_customer_name
    FROM public.customers cu WHERE cu.id = NEW.customer_id;

    INSERT INTO public.notifications (
      user_id, dealership_id, type, title, message,
      action_url, related_entity_type, related_entity_id
    ) VALUES (
      v_owner_id,
      NEW.dealership_id,
      'service_completed',
      'Service finalizat - ' || COALESCE(v_car_label, NEW.order_number),
      'Comanda ' || NEW.order_number || COALESCE(' pentru ' || v_customer_name, '') || ' a fost finalizată.',
      '/service/' || NEW.id,
      'service_order',
      NEW.id
    );

    -- Also notify mechanic if different from owner
    IF NEW.mechanic_id IS NOT NULL AND NEW.mechanic_id != v_owner_id THEN
      INSERT INTO public.notifications (
        user_id, dealership_id, type, title, message,
        action_url, related_entity_type, related_entity_id
      ) VALUES (
        NEW.mechanic_id,
        NEW.dealership_id,
        'service_completed',
        'Service finalizat - ' || COALESCE(v_car_label, NEW.order_number),
        'Comanda ' || NEW.order_number || COALESCE(' pentru ' || v_customer_name, '') || ' a fost finalizată.',
        '/service/' || NEW.id,
        'service_order',
        NEW.id
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_service_completed ON public.service_orders;
CREATE TRIGGER trigger_notify_service_completed
  AFTER UPDATE ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_service_completed();

-- 3. Fix check_itp_rca_expiring action_url: /cars?selected=ID → /cars/ID
CREATE OR REPLACE FUNCTION public.check_itp_rca_expiring()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car RECORD;
  v_owner_id UUID;
  v_count INT := 0;
BEGIN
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
          '/cars/' || v_car.id,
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
          '/cars/' || v_car.id,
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

-- 4. Fix existing notifications with wrong action_urls
UPDATE public.notifications
SET action_url = '/cars/' || related_entity_id
WHERE related_entity_type = 'car'
  AND action_url LIKE '/cars?selected=%';

-- 5. Fix task_assigned trigger: /tasks → /tasks/{id}
CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  creator_name TEXT;
BEGIN
  IF NEW.assigned_to != NEW.created_by THEN
    SELECT full_name INTO creator_name FROM public.profiles WHERE id = NEW.created_by;
    INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    VALUES (
      NEW.assigned_to, NEW.dealership_id, 'task_assigned', 'Task nou asignat',
      creator_name || ' ți-a asignat task-ul: ' || NEW.title,
      '/tasks/' || NEW.id, 'task', NEW.id
    );
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Fix notify_overdue_tasks: /tasks → /tasks/{id}
CREATE OR REPLACE FUNCTION public.notify_overdue_tasks()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  task_record RECORD;
BEGIN
  FOR task_record IN
    SELECT t.id, t.title, t.assigned_to, t.dealership_id
    FROM public.tasks t
    WHERE t.status NOT IN ('completed', 'cancelled')
      AND t.due_date IS NOT NULL AND t.due_date < NOW()
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.related_entity_id = t.id AND n.related_entity_type = 'task'
          AND n.type = 'task_overdue' AND n.created_at > NOW() - INTERVAL '24 hours'
      )
  LOOP
    INSERT INTO public.notifications (user_id, dealership_id, type, title, message, action_url, related_entity_type, related_entity_id)
    VALUES (task_record.assigned_to, task_record.dealership_id, 'task_overdue', 'Task restant!',
      'Task-ul ' || task_record.title || ' a depășit scadența.',
      '/tasks/' || task_record.id, 'task', task_record.id);
  END LOOP;
END;
$$;

-- 7. Fix existing task notification URLs
UPDATE public.notifications
SET action_url = '/tasks/' || related_entity_id
WHERE related_entity_type = 'task'
  AND action_url = '/tasks';
