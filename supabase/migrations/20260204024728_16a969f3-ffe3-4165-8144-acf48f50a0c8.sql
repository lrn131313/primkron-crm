-- Fix trigger to respect explicit is_complete = true values
CREATE OR REPLACE FUNCTION public.update_onboarding_progress()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  completed INTEGER := 0;
BEGIN
  IF NEW.step_company_info THEN completed := completed + 1; END IF;
  IF NEW.step_fiscal_data THEN completed := completed + 1; END IF;
  IF NEW.step_branding THEN completed := completed + 1; END IF;
  IF NEW.step_first_car THEN completed := completed + 1; END IF;
  IF NEW.step_first_customer THEN completed := completed + 1; END IF;
  IF NEW.step_invite_agent THEN completed := completed + 1; END IF;
  IF NEW.step_payment_method THEN completed := completed + 1; END IF;
  
  NEW.completed_steps := completed;
  
  -- MODIFICARE: Respectă is_complete dacă este setat explicit la true
  -- Nu suprascrie dacă utilizatorul/codul setează explicit is_complete = true
  IF NEW.is_complete = true THEN
    -- Păstrează is_complete = true dacă a fost setat explicit
    IF NEW.completed_at IS NULL THEN
      NEW.completed_at := NOW();
    END IF;
  ELSE
    -- Calculează automat doar dacă nu a fost setat explicit
    NEW.is_complete := (completed = NEW.total_steps);
    
    IF NEW.is_complete AND (OLD.is_complete = false OR OLD.is_complete IS NULL) THEN
      NEW.completed_at := NOW();
    END IF;
  END IF;
  
  NEW.updated_at := NOW();
  
  RETURN NEW;
END;
$function$;