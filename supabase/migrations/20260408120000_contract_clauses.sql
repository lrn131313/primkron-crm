-- Contract clauses: custom/additional clauses per contract
CREATE TABLE contract_clauses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_contract_clauses_contract ON contract_clauses(contract_id, sort_order);
CREATE INDEX idx_contract_clauses_dealership ON contract_clauses(dealership_id);

-- Auto-update updated_at
CREATE TRIGGER set_contract_clauses_updated_at
  BEFORE UPDATE ON contract_clauses
  FOR EACH ROW EXECUTE FUNCTION moddatetime(updated_at);

-- RLS (pattern: profiles.dealership_id — same as contract_notes)
ALTER TABLE contract_clauses ENABLE ROW LEVEL SECURITY;

-- SELECT: dealership members can read their own clauses
CREATE POLICY "contract_clauses_select" ON contract_clauses
  FOR SELECT USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- INSERT: dealership members can add clauses to their contracts
CREATE POLICY "contract_clauses_insert" ON contract_clauses
  FOR INSERT WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND contract_id IN (
      SELECT id FROM contracts WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- UPDATE: dealership members can update their own dealership's clauses
CREATE POLICY "contract_clauses_update" ON contract_clauses
  FOR UPDATE
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  )
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- DELETE: dealership members can delete their own dealership's clauses
CREATE POLICY "contract_clauses_delete" ON contract_clauses
  FOR DELETE USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );
