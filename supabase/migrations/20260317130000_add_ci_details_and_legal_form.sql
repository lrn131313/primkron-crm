-- ============================================================================
-- Migration: Add CI issuing details + legal form for companies
-- ============================================================================

-- CI details for persons (issuing authority, dates)
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS id_issued_by VARCHAR(100),
  ADD COLUMN IF NOT EXISTS id_issue_date DATE,
  ADD COLUMN IF NOT EXISTS id_expiry_date DATE;

-- Legal form for companies (SRL, SA, PFA, etc.)
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS legal_form VARCHAR(20);

-- Representative CI issuing details
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS representative_id_issued_by VARCHAR(100),
  ADD COLUMN IF NOT EXISTS representative_id_issue_date DATE,
  ADD COLUMN IF NOT EXISTS representative_id_expiry_date DATE;

COMMENT ON COLUMN customers.id_issued_by IS 'CI emisă de (ex: SPCLEP Brașov)';
COMMENT ON COLUMN customers.id_issue_date IS 'Data emiterii CI';
COMMENT ON COLUMN customers.id_expiry_date IS 'Data expirării CI';
COMMENT ON COLUMN customers.legal_form IS 'Formă juridică: SRL, SA, PFA, II, IF, SNC, SCS, etc.';
COMMENT ON COLUMN customers.representative_id_issued_by IS 'CI reprezentant emisă de';
COMMENT ON COLUMN customers.representative_id_issue_date IS 'Data emiterii CI reprezentant';
COMMENT ON COLUMN customers.representative_id_expiry_date IS 'Data expirării CI reprezentant';
