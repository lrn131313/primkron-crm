-- module.automations was removed from feature_definitions in Slice A
-- (20260528100000) but lingered in the enterprise plan's features jsonb.
-- Drop it so plan feature-sets match the live catalog.
UPDATE public.subscription_plans
SET features = features - 'module.automations'
WHERE code = 'enterprise'
  AND features ? 'module.automations';
