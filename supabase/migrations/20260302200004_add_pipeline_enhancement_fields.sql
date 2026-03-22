-- Pipeline Enhancement: source, priority, follow_up_date, stage_changed_at
-- Adds missing fields identified in PRD comparison

-- Lead source tracking
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS source TEXT
    CHECK (source IN ('website', 'showroom', 'referral', 'social_media', 'phone', 'other'));

-- Deal priority
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high'));

-- Follow-up date for next action
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS follow_up_date DATE;

-- Track when stage last changed (for time-in-stage calculation)
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS stage_changed_at TIMESTAMPTZ DEFAULT NOW();

-- Index for follow-up date queries (e.g. "deals needing follow-up today")
CREATE INDEX IF NOT EXISTS idx_sales_pipeline_follow_up
  ON public.sales_pipeline (dealership_id, follow_up_date)
  WHERE follow_up_date IS NOT NULL;

-- Index for priority filtering
CREATE INDEX IF NOT EXISTS idx_sales_pipeline_priority
  ON public.sales_pipeline (dealership_id, priority);

-- Index for source filtering
CREATE INDEX IF NOT EXISTS idx_sales_pipeline_source
  ON public.sales_pipeline (dealership_id, source)
  WHERE source IS NOT NULL;

-- Set stage_changed_at for existing records to their created_at
UPDATE public.sales_pipeline
  SET stage_changed_at = COALESCE(updated_at, created_at, NOW())
  WHERE stage_changed_at IS NULL;
