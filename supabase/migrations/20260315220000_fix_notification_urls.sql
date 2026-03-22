-- Fix notification action_url for new_lead to use correct route
CREATE OR REPLACE FUNCTION notify_new_lead()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer_name TEXT;
BEGIN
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
    '/pipeline/deals/' || NEW.id,
    'sales_pipeline',
    NEW.id
  );

  RETURN NEW;
END;
$$;
