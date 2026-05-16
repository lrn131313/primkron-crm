-- Advisors audit — PERF-3 + PERF-4
--
-- PERF-3 (unindexed_foreign_keys x63): every public FK whose leading
-- columns are not covered by an existing index gets a covering btree index.
-- Unindexed FKs make joins and — critically for this codebase — ON DELETE
-- cascades slow (delete_car_cascade / delete_sale_cascade / etc. scan child
-- tables). Adding indexes is non-destructive. Dynamic + IF NOT EXISTS so it
-- is idempotent and self-correcting.
--
-- PERF-4 (duplicate_index x1): sales_pipeline has idx_pipeline_stage and
-- idx_sales_pipeline_stage, both exactly `btree (dealership_id, stage)`
-- (verified identical). Drop the redundant one; keep the more descriptively
-- named idx_sales_pipeline_stage.

-- PERF-3
DO $$
DECLARE
  r record;
  idx_name text;
BEGIN
  FOR r IN
    SELECT c.conrelid::regclass::text AS tbl,
           array_agg(a.attname ORDER BY x.ord) AS cols
    FROM pg_constraint c
    CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS x(attnum, ord)
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = x.attnum
    WHERE c.contype = 'f'
      AND c.connamespace = 'public'::regnamespace
      AND NOT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = c.conrelid
          AND (i.indkey::int2[])[0:array_length(c.conkey,1)-1] @> c.conkey
          AND c.conkey <@ (i.indkey::int2[])[0:array_length(c.conkey,1)-1]
      )
    GROUP BY c.conrelid, c.conname
  LOOP
    idx_name := 'idx_' || r.tbl || '_' || array_to_string(r.cols, '_');
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON public.%I (%s)',
      idx_name, r.tbl,
      (SELECT string_agg(quote_ident(col), ', ') FROM unnest(r.cols) col)
    );
  END LOOP;
END $$;

-- PERF-4
DROP INDEX IF EXISTS public.idx_pipeline_stage;
