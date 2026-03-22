-- Add follow_up_date column to sales_pipeline
-- Used to track when a deal needs follow-up action
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS follow_up_date date;

-- Index for querying upcoming follow-ups
CREATE INDEX IF NOT EXISTS idx_sales_pipeline_follow_up_date
  ON public.sales_pipeline(follow_up_date)
  WHERE follow_up_date IS NOT NULL;
