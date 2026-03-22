-- Add customer_feedback and checklist columns to contracts
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS customer_feedback text,
  ADD COLUMN IF NOT EXISTS test_drive_checklist jsonb
    DEFAULT '{"id_verified": false, "agreement_signed": false, "insurance_active": false}'::jsonb;

-- Create contract_attachments table for file uploads
CREATE TABLE IF NOT EXISTS public.contract_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  dealership_id uuid NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES auth.users(id),
  file_name text NOT NULL,
  file_size integer,
  file_type text,
  storage_path text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- RLS for contract_attachments
ALTER TABLE public.contract_attachments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view attachments for their dealership" ON public.contract_attachments;
CREATE POLICY "Users can view attachments for their dealership"
  ON public.contract_attachments FOR SELECT
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

DROP POLICY IF EXISTS "Users can insert attachments for their dealership" ON public.contract_attachments;
CREATE POLICY "Users can insert attachments for their dealership"
  ON public.contract_attachments FOR INSERT
  WITH CHECK (
    dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    AND contract_id IN (SELECT id FROM public.contracts WHERE dealership_id = contract_attachments.dealership_id)
  );

DROP POLICY IF EXISTS "Users can delete attachments for their dealership" ON public.contract_attachments;
CREATE POLICY "Users can delete attachments for their dealership"
  ON public.contract_attachments FOR DELETE
  USING (dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_contract_attachments_contract_id
  ON public.contract_attachments(contract_id);
CREATE INDEX IF NOT EXISTS idx_contract_attachments_dealership_id
  ON public.contract_attachments(dealership_id);

-- Create storage bucket for test drive documents if not exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'test-drive-documents',
  'test-drive-documents',
  false,
  10485760, -- 10MB
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS — restrict by dealership folder path
DROP POLICY IF EXISTS "Users can upload test drive docs" ON storage.objects;
CREATE POLICY "Users can upload test drive docs"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'test-drive-documents'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can view test drive docs" ON storage.objects;
CREATE POLICY "Users can view test drive docs"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'test-drive-documents'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "Users can delete test drive docs" ON storage.objects;
CREATE POLICY "Users can delete test drive docs"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'test-drive-documents'
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] IN (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid())
  );
