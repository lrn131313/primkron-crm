-- =============================================
-- NOTIFICATION TRIGGERS FOR OWNER AND AGENTS
-- =============================================

-- 1. Function to notify when a task is assigned to someone
CREATE OR REPLACE FUNCTION public.notify_task_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assigner_name TEXT;
BEGIN
  -- Only notify if assigned to someone other than the creator
  IF NEW.assigned_to IS DISTINCT FROM NEW.created_by THEN
    -- Get the name of the person who assigned the task
    SELECT full_name INTO v_assigner_name
    FROM profiles WHERE id = NEW.created_by;
    
    INSERT INTO notifications (
      user_id,
      dealership_id,
      type,
      title,
      message,
      action_url,
      related_entity_id,
      related_entity_type
    ) VALUES (
      NEW.assigned_to,
      NEW.dealership_id,
      'task_assigned',
      'Task nou asignat',
      COALESCE(v_assigner_name, 'Cineva') || ' ți-a asignat: ' || NEW.title,
      '/tasks',
      NEW.id,
      'task'
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- 2. Trigger for new task creation
CREATE TRIGGER on_task_created_notify
  AFTER INSERT ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION notify_task_assigned();

-- 3. Function to notify when task is reassigned
CREATE OR REPLACE FUNCTION public.notify_task_reassigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assigner_name TEXT;
BEGIN
  -- Only notify if assigned_to changed and new assignee is different from who made the change
  IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to THEN
    -- Get the name of the person who reassigned
    SELECT full_name INTO v_assigner_name
    FROM profiles WHERE id = auth.uid();
    
    -- Notify the new assignee (if not themselves)
    IF NEW.assigned_to != auth.uid() THEN
      INSERT INTO notifications (
        user_id,
        dealership_id,
        type,
        title,
        message,
        action_url,
        related_entity_id,
        related_entity_type
      ) VALUES (
        NEW.assigned_to,
        NEW.dealership_id,
        'task_assigned',
        'Task reasignat',
        COALESCE(v_assigner_name, 'Cineva') || ' ți-a reasignat: ' || NEW.title,
        '/tasks',
        NEW.id,
        'task'
      );
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- 4. Trigger for task reassignment
CREATE TRIGGER on_task_reassigned_notify
  AFTER UPDATE OF assigned_to ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION notify_task_reassigned();

-- 5. Function to notify when a test drive is scheduled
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
  -- Only for test_drive documents with a date set
  IF NEW.document_type = 'test_drive' AND NEW.test_drive_date IS NOT NULL THEN
    -- Get car info
    SELECT make || ' ' || model INTO v_car_info
    FROM cars WHERE id = NEW.car_id;
    
    -- Get customer name
    SELECT COALESCE(
      NULLIF(TRIM(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')), ''),
      company_name,
      'Client'
    ) INTO v_customer_name 
    FROM customers WHERE id = NEW.customer_id;
    
    -- Notify the creator of the test drive
    INSERT INTO notifications (
      user_id,
      dealership_id,
      type,
      title,
      message,
      action_url,
      related_entity_id,
      related_entity_type
    ) VALUES (
      NEW.created_by,
      NEW.dealership_id,
      'system',
      'Test drive programat',
      'Test drive cu ' || v_customer_name || ' pentru ' || COALESCE(v_car_info, 'vehicul'),
      '/test-drives',
      NEW.id,
      'contract'
    );
  END IF;
  
  RETURN NEW;
END;
$$;

-- 6. Trigger for new test drive creation
CREATE TRIGGER on_test_drive_created_notify
  AFTER INSERT ON contracts
  FOR EACH ROW
  EXECUTE FUNCTION notify_test_drive_scheduled();