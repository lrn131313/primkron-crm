-- Fix customer_documents INSERT policy
DROP POLICY IF EXISTS "Users can insert customer documents for own dealership" ON customer_documents;
CREATE POLICY "Users can insert customer documents for own dealership"
  ON customer_documents FOR INSERT
  WITH CHECK (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- Also fix SELECT policy for consistency
DROP POLICY IF EXISTS "Users can view own dealership customer documents" ON customer_documents;
CREATE POLICY "Users can view own dealership customer documents"
  ON customer_documents FOR SELECT
  USING (
    dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

-- Also fix UPDATE policy
DROP POLICY IF EXISTS "Users can update own dealership customer documents" ON customer_documents;
CREATE POLICY "Users can update own dealership customer documents"
  ON customer_documents FOR UPDATE
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()))
  WITH CHECK (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));
