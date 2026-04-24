-- WhatsApp integration — Phase 1, step 5: subscription feature flag
--
-- subscription_plans.features is JSONB array of string feature keys,
-- e.g. ["inventory", "customers", "tasks"]. We append 'whatsapp_integration'
-- to the Premium and Enterprise plans only (Basic stays without).

-- Add feature to Premium (already has pipeline, reports)
UPDATE public.subscription_plans
SET features = features || '["whatsapp_integration"]'::jsonb
WHERE code = 'premium'
  AND NOT (features @> '["whatsapp_integration"]'::jsonb);

-- Add feature to Enterprise
UPDATE public.subscription_plans
SET features = features || '["whatsapp_integration"]'::jsonb
WHERE code = 'enterprise'
  AND NOT (features @> '["whatsapp_integration"]'::jsonb);
