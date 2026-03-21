-- Fix validate_cnp_cui trigger: cnp_cui column was dropped and split into cnp + cui
-- The old trigger references NEW.cnp_cui which no longer exists

-- Drop the old trigger
DROP TRIGGER IF EXISTS trigger_validate_cnp_cui ON customers;

-- Replace the function to use the new separate columns
CREATE OR REPLACE FUNCTION validate_cnp_cui()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.customer_type = 'individual' THEN
    IF NEW.cnp IS NOT NULL AND LENGTH(NEW.cnp) != 13 THEN
      RAISE EXCEPTION 'CNP trebuie să aibă 13 cifre pentru persoană fizică';
    END IF;
  ELSIF NEW.customer_type = 'business' THEN
    IF NEW.cui IS NOT NULL AND (LENGTH(NEW.cui) < 2 OR LENGTH(NEW.cui) > 10) THEN
      RAISE EXCEPTION 'CUI invalid pentru persoană juridică';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Re-create the trigger
CREATE TRIGGER trigger_validate_cnp_cui
BEFORE INSERT OR UPDATE ON customers
FOR EACH ROW
EXECUTE FUNCTION validate_cnp_cui();
