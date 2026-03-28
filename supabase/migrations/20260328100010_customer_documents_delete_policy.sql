-- Allow authenticated users to delete their dealership's customer documents
CREATE POLICY "Users can delete own dealership customer documents"
  ON customer_documents FOR DELETE
  USING (dealership_id = (SELECT dealership_id FROM profiles WHERE id = auth.uid()));
