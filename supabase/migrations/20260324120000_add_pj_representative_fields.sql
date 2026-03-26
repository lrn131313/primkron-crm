-- Add missing PJ representative and contact person fields
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS representative_birth_date date,
  ADD COLUMN IF NOT EXISTS representative_driving_license text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS contact_email text;

COMMENT ON COLUMN customers.representative_birth_date IS 'Data naștere reprezentant legal (PJ) — autofill din CNP';
COMMENT ON COLUMN customers.representative_driving_license IS 'Nr. permis auto reprezentant legal (PJ)';
COMMENT ON COLUMN customers.contact_phone IS 'Telefon direct persoană de contact (PJ)';
COMMENT ON COLUMN customers.contact_email IS 'Email direct persoană de contact (PJ)';
