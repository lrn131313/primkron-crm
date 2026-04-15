-- Pipeline soft-delete: keep lead history and linked activity intact.
ALTER TABLE public.sales_pipeline
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_sales_pipeline_deleted_at
  ON public.sales_pipeline (dealership_id, deleted_at)
  WHERE deleted_at IS NULL;
