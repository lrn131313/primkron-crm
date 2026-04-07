-- Add JSONB column for configurable stagnation thresholds per stage
-- NULL = use app-level defaults. Partial overrides merge with defaults.
ALTER TABLE public.dealerships
ADD COLUMN IF NOT EXISTS pipeline_stagnation_thresholds JSONB;

COMMENT ON COLUMN public.dealerships.pipeline_stagnation_thresholds IS
  'Per-stage stagnation thresholds in days. Keys: nou, contactat, interesat, oferta_trimisa, negociere. NULL = defaults.';
