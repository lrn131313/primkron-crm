ALTER TABLE public.sales ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION public.fn_sales_optimistic_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.version != NEW.version - 1 THEN
    RAISE EXCEPTION 'Conflict: sale was modified by another user. Please refresh and try again.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sales_optimistic_lock ON public.sales;
CREATE TRIGGER trg_sales_optimistic_lock
  BEFORE UPDATE ON public.sales
  FOR EACH ROW
  WHEN (NEW.version IS DISTINCT FROM OLD.version)
  EXECUTE FUNCTION public.fn_sales_optimistic_lock();
