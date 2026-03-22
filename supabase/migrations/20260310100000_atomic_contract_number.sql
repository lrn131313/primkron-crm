-- ============================================================
-- Migration: Atomic contract number generation via trigger
-- Fixes race condition where Date.now() could produce duplicates
-- Uses pg_advisory_xact_lock for concurrency safety
-- ============================================================

CREATE OR REPLACE FUNCTION public.generate_contract_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT;
  v_year TEXT;
  v_max_seq INTEGER;
BEGIN
  v_year := EXTRACT(YEAR FROM now())::TEXT;

  v_prefix := CASE NEW.document_type
    WHEN 'cvcs' THEN 'CVC'
    WHEN 'test_drive' THEN 'TD'
    WHEN 'cvc_cadru' THEN 'CC'
    WHEN 'oferta' THEN 'OFR'
    WHEN 'anexa_spec' THEN 'ANX'
    WHEN 'ditl_inreg' THEN 'DIN'
    WHEN 'ditl_scot' THEN 'DSC'
    WHEN 'atestare' THEN 'ATF'
    WHEN 'pvr' THEN 'PVR'
    ELSE 'DOC'
  END;

  -- Advisory lock prevents concurrent inserts from getting same number
  PERFORM pg_advisory_xact_lock(
    hashtext(NEW.dealership_id::TEXT || NEW.document_type || v_year)
  );

  -- Find max existing sequence for this dealership/type/year
  SELECT COALESCE(MAX(
    CASE
      WHEN contract_number ~ ('^' || v_prefix || '-' || v_year || '-[0-9]+$')
      THEN CAST(SUBSTRING(contract_number FROM '[0-9]+$') AS INTEGER)
      ELSE 0
    END
  ), 0) INTO v_max_seq
  FROM public.contracts
  WHERE dealership_id = NEW.dealership_id
    AND document_type = NEW.document_type;

  NEW.contract_number := v_prefix || '-' || v_year || '-' || LPAD((v_max_seq + 1)::TEXT, 6, '0');

  RETURN NEW;
END;
$$;

-- Drop if exists to be safe
DROP TRIGGER IF EXISTS generate_contract_number_trigger ON public.contracts;

CREATE TRIGGER generate_contract_number_trigger
  BEFORE INSERT ON public.contracts
  FOR EACH ROW
  EXECUTE FUNCTION public.generate_contract_number();
