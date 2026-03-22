-- Create storage bucket for e-Factura XML files
INSERT INTO storage.buckets (id, name, public)
VALUES ('efactura-xml', 'efactura-xml', false)
ON CONFLICT (id) DO NOTHING;

-- RLS: users can only access their dealership's files
CREATE POLICY "efactura_xml_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'efactura-xml'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE POLICY "efactura_xml_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'efactura-xml'
    AND (storage.foldername(name))[1] = (
      SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Add xml_storage_path column to invoices table
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS xml_storage_path TEXT;
