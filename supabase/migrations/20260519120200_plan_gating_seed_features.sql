-- Plan tier gating — seed feature_definitions catalog (9 rows) and
-- populate subscription_plans.features (jsonb arrays) with the plan
-- tier map.
--
-- THIS IS THE DB-SIDE SOURCE-OF-TRUTH for src/lib/featurePlans.ts.
-- Slice 10 drift checker validates the two stay aligned.
--
-- feature_definitions actual columns: id, code, name, description,
-- is_premium, created_at. is_premium = true marks "plan-gated" (vs
-- admin-defined ad-hoc features that future admins may add).
--
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 1 / Task 1.3)

-- 1) Seed feature_definitions catalog (9 gated module keys)
INSERT INTO public.feature_definitions (code, name, description, is_premium)
VALUES
  ('module.test_drive',   'Test Drive',   'Programare și gestionare test drive-uri',           true),
  ('module.documents',    'Documente',    'Generare contracte cu semnătură electronică',       true),
  ('module.tasks',        'Sarcini',      'Organizează echipa cu sarcini, atribuire, termene', true),
  ('module.messages',     'Mesaje',       'Chat intern între membrii dealership-ului',         true),
  ('module.sales',        'Vânzări',      'Închide vânzări, gestionează ciclul complet',       true),
  ('module.service',      'Service',      'Atelier auto: comenzi, piese, status',              true),
  ('module.invoices',     'Facturi',      'Emitere și gestionare facturi fiscale',             true),
  ('module.automations',  'Automatizări', 'Reguli automate între module',                      true),
  ('module.integrations', 'Integrări',    'Conectare cu servicii externe',                     true)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    is_premium = EXCLUDED.is_premium;

-- 2) Populate subscription_plans.features with the plan tier map
--    basic      (Silver)   = [] (no gated module unlocked beyond universal)
--    premium    (Gold)     = 6 Gold features
--    enterprise (Platinum) = 6 Gold + 3 Platinum features

UPDATE public.subscription_plans
   SET features = '[]'::jsonb
 WHERE code = 'basic';

UPDATE public.subscription_plans
   SET features = jsonb_build_array(
         'module.test_drive', 'module.documents', 'module.tasks',
         'module.messages',   'module.sales',     'module.service'
       )
 WHERE code = 'premium';

UPDATE public.subscription_plans
   SET features = jsonb_build_array(
         'module.test_drive', 'module.documents', 'module.tasks',
         'module.messages',   'module.sales',     'module.service',
         'module.invoices',   'module.automations', 'module.integrations'
       )
 WHERE code = 'enterprise';
