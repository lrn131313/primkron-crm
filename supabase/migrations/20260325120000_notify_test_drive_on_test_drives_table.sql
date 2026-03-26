-- =============================================================================
-- Migration: Add notification trigger on test_drives table
-- The old trigger fired on documents (contracts) but test drives now use
-- the standalone test_drives table → old trigger never fired.
-- =============================================================================

-- Function: notify when a test drive is scheduled (INSERT on test_drives)
CREATE OR REPLACE FUNCTION public.notify_test_drive_scheduled_v2()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_car_info     TEXT;
  v_customer_name TEXT;
BEGIN
  -- Only notify when there's an actual scheduled date
  IF NEW.test_drive_date IS NULL THEN
    RETURN NEW;
  END IF;

  -- Car label
  SELECT make || ' ' || model INTO v_car_info
  FROM public.cars WHERE id = NEW.car_id;

  -- Customer name (PF sau PJ)
  SELECT COALESCE(
    NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
    company_name,
    'Client'
  ) INTO v_customer_name
  FROM public.customers WHERE id = NEW.customer_id;

  INSERT INTO public.notifications (
    user_id,
    dealership_id,
    type,
    title,
    message,
    action_url,
    related_entity_id,
    related_entity_type
  ) VALUES (
    COALESCE(NEW.created_by, NEW.assigned_agent_id),
    NEW.dealership_id,
    'test_drive_scheduled',
    'Test drive programat',
    'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
    '/test-drives/' || NEW.id,
    NEW.id,
    'test_drive'
  );

  RETURN NEW;
END;
$$;

-- Drop old trigger (on contracts) if still exists
DROP TRIGGER IF EXISTS trigger_notify_test_drive_scheduled ON public.contracts;

-- Attach new trigger to test_drives
DROP TRIGGER IF EXISTS trigger_notify_test_drive_scheduled_v2 ON public.test_drives;
CREATE TRIGGER trigger_notify_test_drive_scheduled_v2
  AFTER INSERT ON public.test_drives
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_test_drive_scheduled_v2();
