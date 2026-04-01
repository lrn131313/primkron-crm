-- ============================================================
-- Car Documents: file uploads per car (like customer_documents)
-- ============================================================

CREATE TABLE IF NOT EXISTS car_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  car_id UUID NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_type TEXT,
  file_size BIGINT,
  description TEXT,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_car_documents_car_id ON car_documents(car_id);
CREATE INDEX idx_car_documents_dealership_id ON car_documents(dealership_id);

ALTER TABLE car_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "car_documents_select" ON car_documents
  FOR SELECT USING (
    dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

CREATE POLICY "car_documents_insert" ON car_documents
  FOR INSERT WITH CHECK (
    dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

CREATE POLICY "car_documents_delete" ON car_documents
  FOR DELETE USING (
    dealership_id IN (SELECT dealership_id FROM profiles WHERE id = auth.uid())
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON car_documents TO authenticated;
