-- F5.2 — sales_pipeline performance indexes
--
-- Default list/kanban load orders by updated_at DESC and every query already
-- filters dealership_id + deleted_at IS NULL. Existing indexes cover stage,
-- assignee, source, priority, follow_up etc., but not the ordered scan or the
-- ILIKE deal_name search used by useServerPaginatedQuery.
--
-- Adding two partial indexes:
--   1. Composite (dealership_id, updated_at DESC) WHERE deleted_at IS NULL
--      — eliminates the per-tenant sort pass on the default query.
--   2. GIN trigram on deal_name WHERE deleted_at IS NULL
--      — accelerates ILIKE '%term%' against the search bar.
--
-- pg_trgm is already enabled (see 20260402200000_server_pagination_indexes.sql),
-- but `CREATE EXTENSION IF NOT EXISTS` keeps the migration idempotent in fresh
-- environments.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_sales_pipeline_dealership_updated_at
  ON public.sales_pipeline(dealership_id, updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sales_pipeline_deal_name_trgm
  ON public.sales_pipeline USING gin(deal_name gin_trgm_ops)
  WHERE deleted_at IS NULL;
