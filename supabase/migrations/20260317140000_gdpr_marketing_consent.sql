-- Feature 6: GDPR Marketing Consent (separate from contractual)
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_channels TEXT[]; -- e.g. {'email', 'sms', 'phone'}

-- Feature 7: Contract Party Snapshots
CREATE TABLE IF NOT EXISTS contract_party_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id),
  snapshot_data JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_contract_party_snapshots_contract ON contract_party_snapshots(contract_id);

ALTER TABLE contract_party_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dealership snapshots" ON contract_party_snapshots
  FOR ALL USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));
