-- =====================================================================
-- Lock dealership_document_templates writes to saas_admin only.
--
-- Security finding (E2E test 2026-05-10): T1.1 hid the "Personalizează"
-- button for dealers, but the RLS policies still allowed any dealership
-- user to INSERT / UPDATE / DELETE rows scoped to their own
-- dealership_id. A dealer typing /setari/documente/sablon/:type without
-- the ?readonly=1 query param could access the editor and persist
-- changes — bypassing the intray + admin review flow.
--
-- New model:
--   * SELECT: dealers + saas_admin (unchanged — dealers must read their
--     templates to render contracts).
--   * INSERT/UPDATE/DELETE: saas_admin ONLY. All template authoring goes
--     through the admin act-as flow (act-as via ?dealership=:id) or
--     dealer's intray request → admin processes.
--
-- Existing rows stay as they are; this only restricts who can write
-- new ones.
-- =====================================================================

BEGIN;

DROP POLICY IF EXISTS dealership_document_templates_insert ON public.dealership_document_templates;
CREATE POLICY dealership_document_templates_insert
  ON public.dealership_document_templates FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS dealership_document_templates_update ON public.dealership_document_templates;
CREATE POLICY dealership_document_templates_update
  ON public.dealership_document_templates FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

DROP POLICY IF EXISTS dealership_document_templates_delete ON public.dealership_document_templates;
CREATE POLICY dealership_document_templates_delete
  ON public.dealership_document_templates FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'saas_admin')
  );

NOTIFY pgrst, 'reload schema';

COMMIT;
