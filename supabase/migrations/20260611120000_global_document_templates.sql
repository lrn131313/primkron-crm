-- =====================================================================
-- Default document templates: rows with dealership_id IS NULL are the
-- GLOBAL default for their document_type. Resolution at contract
-- creation: dealer-specific active row → global active row.
-- Writes stay saas_admin-only (migration 20260510180000 policies are
-- role-only checks, so NULL-dealership rows are already writable by
-- admin). Only SELECT needs to open up for global rows.
-- =====================================================================
BEGIN;

ALTER TABLE public.dealership_document_templates
  ALTER COLUMN dealership_id DROP NOT NULL;

-- One active GLOBAL template per document_type.
CREATE UNIQUE INDEX IF NOT EXISTS dealership_document_templates_global_active_uniq
  ON public.dealership_document_templates (document_type)
  WHERE is_active = true AND dealership_id IS NULL;

DROP POLICY IF EXISTS "dealership_document_templates_select" ON public.dealership_document_templates;
CREATE POLICY "dealership_document_templates_select"
  ON public.dealership_document_templates FOR SELECT
  TO authenticated
  USING (
    dealership_id IS NULL
    OR dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

NOTIFY pgrst, 'reload schema';
COMMIT;
