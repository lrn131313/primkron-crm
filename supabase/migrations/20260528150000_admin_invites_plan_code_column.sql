-- Slice F2: attach a subscription plan_code to each invitation so the
-- caller picks the plan at invite time (instead of every dealer landing
-- on Silver/basic). Edge function looks up the plan_id by code when
-- creating the trial subscription.
ALTER TABLE public.admin_invites
  ADD COLUMN IF NOT EXISTS plan_code text;

ALTER TABLE public.admin_invites
  DROP CONSTRAINT IF EXISTS admin_invites_plan_code_check;
ALTER TABLE public.admin_invites
  ADD CONSTRAINT admin_invites_plan_code_check
  CHECK (plan_code IS NULL OR plan_code IN ('basic','premium','enterprise'));

COMMENT ON COLUMN public.admin_invites.plan_code IS
  'subscription_plans.code chosen at invite time; NULL preserves legacy rows on basic.';
