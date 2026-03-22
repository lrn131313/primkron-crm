-- Add GDPR consent and extra fields to customers table
-- Fields: gdpr_consent, gdpr_consent_date, driving_license_number, birth_date

ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS gdpr_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gdpr_consent_date timestamptz,
  ADD COLUMN IF NOT EXISTS driving_license_number text,
  ADD COLUMN IF NOT EXISTS birth_date date;

-- Add a check: if gdpr_consent is true, gdpr_consent_date must be set
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'chk_gdpr_consent_date'
      AND table_name = 'customers'
  ) THEN
    ALTER TABLE public.customers
      ADD CONSTRAINT chk_gdpr_consent_date
        CHECK (gdpr_consent = false OR gdpr_consent_date IS NOT NULL);
  END IF;
END;
$$;

COMMENT ON COLUMN public.customers.gdpr_consent IS 'GDPR consent given by the customer';
COMMENT ON COLUMN public.customers.gdpr_consent_date IS 'Date when GDPR consent was given';
COMMENT ON COLUMN public.customers.driving_license_number IS 'Driving license number';
COMMENT ON COLUMN public.customers.birth_date IS 'Customer birth date';
