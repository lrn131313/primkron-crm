-- Protect sensitive onboarding_progress columns from non-admin modification
-- Only saas_admin (or service_role / webhooks where auth.uid() IS NULL) can modify:
--   step_payment_method
--
-- is_complete is calculated by the existing update_onboarding_progress trigger,
-- so we block direct writes to it from non-admin users too (the trigger handles it)

CREATE OR REPLACE FUNCTION protect_onboarding_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

-- Fire BEFORE UPDATE, BEFORE the update_onboarding_progress trigger
-- so it rejects unauthorized changes before any calculation happens
CREATE TRIGGER protect_onboarding_admin_columns_trigger
  BEFORE UPDATE ON onboarding_progress
  FOR EACH ROW
  EXECUTE FUNCTION protect_onboarding_admin_columns();
