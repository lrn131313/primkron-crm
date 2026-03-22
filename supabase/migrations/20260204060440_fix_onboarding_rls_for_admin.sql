-- Fix: Allow saas_admin to update onboarding_progress (for granting/revoking access)
DROP POLICY IF EXISTS "Dealers update own onboarding" ON onboarding_progress;

CREATE POLICY "Dealers and admin update onboarding"
ON onboarding_progress FOR UPDATE
USING (
  dealership_id = get_user_dealership_id(auth.uid())
  OR is_saas_admin(auth.uid())
);
