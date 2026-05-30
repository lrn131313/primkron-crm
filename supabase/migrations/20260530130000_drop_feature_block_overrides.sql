-- D2/B1: the admin entitlement model is now grant-extra-only (no blocking).
-- Plan-included features are locked ON; per-dealer overrides only ever ENABLE
-- extras (enabled=true) or are absent. Any legacy enabled=false row would still
-- BLOCK at runtime (dealership_has_feature returns the override unconditionally),
-- so purge them — access for these (dealer, feature) pairs reverts to the plan default.
DELETE FROM public.dealership_features WHERE enabled = false;
