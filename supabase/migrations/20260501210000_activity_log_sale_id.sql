-- Add sale_id to activity_log so sale-scoped activity feeds can query a single
-- indexed column (mirroring the existing customer_id / car_id pattern) instead
-- of the OR(entity_id, metadata->>sale_id) fallback used by the Sale detail
-- page. Also adds a generic get_sale_activity_counts RPC so the UI can show
-- real per-entity-type totals (server-side count, not client-side from the
-- paginated 50-row window).

ALTER TABLE public.activity_log
  ADD COLUMN IF NOT EXISTS sale_id UUID REFERENCES public.sales(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_activity_log_sale
  ON public.activity_log(sale_id, created_at DESC)
  WHERE sale_id IS NOT NULL;

-- Backfill from existing data:
--   1) entity_type IN ('sale','sales') -> sale_id := entity_id
--   2) metadata ? 'sale_id'            -> sale_id := metadata->>'sale_id'
UPDATE public.activity_log
   SET sale_id = entity_id
 WHERE sale_id IS NULL
   AND entity_type IN ('sale', 'sales')
   AND entity_id IS NOT NULL;

UPDATE public.activity_log
   SET sale_id = (metadata->>'sale_id')::uuid
 WHERE sale_id IS NULL
   AND metadata ? 'sale_id'
   AND (metadata->>'sale_id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

-- BEFORE INSERT trigger: auto-populate sale_id when not provided explicitly.
-- Mirrors the auto-derivation that callers already do for customer_id today.
CREATE OR REPLACE FUNCTION public._set_activity_log_sale_id()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_meta_sale_id UUID;
BEGIN
  IF NEW.sale_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.entity_type IN ('sale', 'sales') AND NEW.entity_id IS NOT NULL THEN
    NEW.sale_id := NEW.entity_id;
    RETURN NEW;
  END IF;

  IF NEW.metadata IS NOT NULL AND NEW.metadata ? 'sale_id' THEN
    BEGIN
      v_meta_sale_id := (NEW.metadata->>'sale_id')::uuid;
      NEW.sale_id := v_meta_sale_id;
    EXCEPTION WHEN invalid_text_representation THEN
      -- malformed sale_id in metadata — ignore, leave column null
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_activity_log_set_sale_id ON public.activity_log;
CREATE TRIGGER trg_activity_log_set_sale_id
  BEFORE INSERT ON public.activity_log
  FOR EACH ROW
  EXECUTE FUNCTION public._set_activity_log_sale_id();

-- RPC: counts per entity_type for a sale (mirror of get_activity_counts /
-- get_car_activity_counts). Returns true totals from the DB, NOT capped by
-- the UI's 50-row pagination window.
CREATE OR REPLACE FUNCTION public.get_sale_activity_counts(p_sale_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    jsonb_object_agg(entity_type, cnt),
    '{}'::jsonb
  )
  FROM (
    SELECT entity_type, COUNT(*)::int AS cnt
      FROM public.activity_log
     WHERE sale_id = p_sale_id
       AND entity_type IS NOT NULL
     GROUP BY entity_type
  ) sub;
$$;

GRANT EXECUTE ON FUNCTION public.get_sale_activity_counts(uuid) TO authenticated;
