-- Plan tier gating — helper function.
--
-- Returns true if the dealership's CURRENT plan grants the feature,
-- OR if there's an explicit dealership_features override flipping it on.
-- Returns false otherwise (no subscription, inactive, override false, null inputs).
--
-- SECURITY INVOKER on purpose: RLS on subscriptions / dealership_features
-- filters naturally. Passing another tenant's dealership_id returns 0 rows
-- → feature denied. No INV-54 leak path.
--
-- STABLE + (SELECT ...) wrap at call sites → InitPlan hoist (PERF-1 pattern).
--
-- Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 1)

CREATE OR REPLACE FUNCTION public.dealership_has_feature(
  p_dealership_id uuid,
  p_feature_code text
) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_override boolean;
  v_features jsonb;
BEGIN
  IF p_dealership_id IS NULL OR p_feature_code IS NULL THEN
    RETURN false;
  END IF;

  -- 1) Per-dealership override beats plan baseline
  SELECT enabled INTO v_override
    FROM public.dealership_features
   WHERE dealership_id = p_dealership_id
     AND feature_code = p_feature_code
   LIMIT 1;
  IF v_override IS NOT NULL THEN
    RETURN v_override;
  END IF;

  -- 2) Plan baseline (jsonb array on subscription_plans.features)
  SELECT sp.features INTO v_features
    FROM public.subscriptions s
    JOIN public.subscription_plans sp ON sp.id = s.plan_id
   WHERE s.dealership_id = p_dealership_id
     AND s.status IN ('trial','active','grace','suspended')
   ORDER BY s.created_at DESC
   LIMIT 1;

  IF v_features IS NULL THEN
    RETURN false;
  END IF;

  RETURN v_features ? p_feature_code;
END $$;

REVOKE EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.dealership_has_feature(uuid, text) TO authenticated;

COMMENT ON FUNCTION public.dealership_has_feature(uuid, text) IS
  'Plan tier gating — returns true iff dealership''s active plan grants the feature OR override flips it on. Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md';
