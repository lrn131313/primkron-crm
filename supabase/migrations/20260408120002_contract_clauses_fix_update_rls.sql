-- Fix UPDATE policy: prevent contract_id tampering via WITH CHECK
DROP POLICY IF EXISTS "contract_clauses_update" ON contract_clauses;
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
    AND contract_id IN (
      SELECT id FROM contracts WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );
