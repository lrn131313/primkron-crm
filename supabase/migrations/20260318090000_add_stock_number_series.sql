-- Add stock_number as a valid document_type in document_series.
-- This allows dealerships to configure stock number format (prefix + auto-increment)
-- similar to how document numbering works.

-- Step 1: Drop and recreate the CHECK constraint to include 'stock_number'
ALTER TABLE public.document_series
  DROP CONSTRAINT IF EXISTS document_series_document_type_check;

ALTER TABLE public.document_series
  ADD CONSTRAINT document_series_document_type_check
  CHECK (document_type IN ('antecontract', 'contract', 'factura', 'chitanta', 'proces_verbal', 'stock_number'));

-- Step 2: Insert default stock_number series for all existing dealerships
INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
SELECT d.id, 'stock_number', 'STK', 1, 5
  FROM public.dealerships d
 WHERE NOT EXISTS (
   SELECT 1 FROM public.document_series ds
    WHERE ds.dealership_id = d.id AND ds.document_type = 'stock_number'
 );
