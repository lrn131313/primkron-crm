-- Add vat_payer column to dealerships table
-- Required for onboarding step 1 (company data from ANAF)
ALTER TABLE public.dealerships ADD COLUMN IF NOT EXISTS vat_payer BOOLEAN DEFAULT false;
