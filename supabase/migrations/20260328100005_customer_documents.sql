-- Customer documents — uploaded files (non-contract) per customer
CREATE TABLE IF NOT EXISTS customer_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES sales(id) ON DELETE SET NULL,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT,              -- MIME type
  file_size INTEGER,           -- bytes
  description TEXT,            -- optional user note
  uploaded_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ       -- soft delete
);

CREATE INDEX IF NOT EXISTS idx_customer_documents_customer ON customer_documents(customer_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_customer_documents_dealership ON customer_documents(dealership_id);

ALTER TABLE customer_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dealership customer documents"
  ON customer_documents FOR SELECT
  USING (dealership_id = get_user_dealership_id(auth.uid()));

CREATE POLICY "Users can insert customer documents for own dealership"
  ON customer_documents FOR INSERT
  WITH CHECK (dealership_id = get_user_dealership_id(auth.uid()));

CREATE POLICY "Users can update own dealership customer documents"
  ON customer_documents FOR UPDATE
  USING (dealership_id = get_user_dealership_id(auth.uid()));
