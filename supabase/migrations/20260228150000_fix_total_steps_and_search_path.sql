-- =============================================================================
-- Fix #1: Ensure total_steps is always 7
-- Bug: update_onboarding_progress trigger counts 7 step flags but the
--      total_steps column may have a different default, causing is_complete
--      to never become TRUE.
-- =============================================================================

ALTER TABLE onboarding_progress ALTER COLUMN total_steps SET DEFAULT 7;
UPDATE onboarding_progress SET total_steps = 7 WHERE total_steps != 7;

-- =============================================================================
-- Fix #2: Add SET search_path = public to protect_onboarding_admin_columns()
-- Bug: The function is SECURITY DEFINER but lacked SET search_path = public,
--      which is a security best practice to prevent search_path hijacking.
-- =============================================================================

CREATE OR REPLACE FUNCTION protect_onboarding_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / superuser context (triggers, edge functions, webhooks)
  -- auth.uid() is NULL in these contexts
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- Allow saas_admin to modify anything
  IF is_saas_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;

  -- For non-admin users: block modification of step_payment_method
  IF NEW.step_payment_method IS DISTINCT FROM OLD.step_payment_method THEN
    RAISE EXCEPTION 'Nu ai permisiunea să modifici accesul la plată.';
  END IF;

  RETURN NEW;
END;
$$;
