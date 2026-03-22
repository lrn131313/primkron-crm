-- MEDIUM #11: Server-side validation on dealerships table.
-- Prevents empty/invalid company data even if frontend is bypassed.
-- NOTE: company_name and cui may start as placeholder values ('Companie nouă', 'TEMP_xxx')
-- during initial dealership creation, so we only validate non-placeholder patterns
-- when the onboarding step marks them as complete.

-- Basic non-empty checks (allow placeholder values during creation)
ALTER TABLE public.dealerships
  ADD CONSTRAINT chk_company_name_not_empty
    CHECK (length(trim(company_name)) > 0),
  ADD CONSTRAINT chk_cui_not_empty
    CHECK (length(trim(cui)) > 0);

-- Email format validation (only when email is set — it's nullable during creation)
ALTER TABLE public.dealerships
  ADD CONSTRAINT chk_email_format
    CHECK (email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- Phone validation: only digits, +, spaces, dashes, parens (when set)
ALTER TABLE public.dealerships
  ADD CONSTRAINT chk_phone_format
    CHECK (phone IS NULL OR phone ~ '^[0-9+\s\-()]{6,20}$');

-- Address fields: non-empty when set (these are nullable during creation)
ALTER TABLE public.dealerships
  ADD CONSTRAINT chk_address_not_empty
    CHECK (address IS NULL OR length(trim(address)) > 0),
  ADD CONSTRAINT chk_city_not_empty
    CHECK (city IS NULL OR length(trim(city)) > 0),
  ADD CONSTRAINT chk_county_not_empty
    CHECK (county IS NULL OR length(trim(county)) > 0);
