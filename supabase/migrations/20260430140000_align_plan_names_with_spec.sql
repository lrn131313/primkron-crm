-- Align subscription_plans display names with PLANS-SPEC.md (Silver/Gold/Platinum).
-- Only the user-facing `name` column changes — `code` (basic|premium|enterprise)
-- stays so existing FK references, Stripe price metadata, and feature gating
-- in code keep working. The Stripe price IDs themselves are left untouched
-- because changing them requires re-creating products + migrating customers.

UPDATE public.subscription_plans
SET name = 'Silver', updated_at = now()
WHERE code = 'basic';

UPDATE public.subscription_plans
SET name = 'Gold', updated_at = now()
WHERE code = 'premium';

UPDATE public.subscription_plans
SET name = 'Platinum', updated_at = now()
WHERE code = 'enterprise';
