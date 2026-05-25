-- Plan tier gating — indexes required by dealership_has_feature() for
-- InitPlan-fast lookup. Both tables are tiny today but the function will
-- be hit once per query × many queries.
--
-- Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 1 / Task 1.2)

-- 1) dealership_features lookup by (dealership_id, feature_code)
--    Unique constraint enforces: one row per dealership per feature.
CREATE UNIQUE INDEX IF NOT EXISTS dealership_features_dealership_code_uniq
  ON public.dealership_features (dealership_id, feature_code);

-- 2) subscriptions lookup by (dealership_id, created_at DESC) for the
--    active-row pick. Partial index — only rows in active states.
CREATE INDEX IF NOT EXISTS subscriptions_active_by_dealership_idx
  ON public.subscriptions (dealership_id, created_at DESC)
  WHERE status IN ('trial','active','grace','suspended');
