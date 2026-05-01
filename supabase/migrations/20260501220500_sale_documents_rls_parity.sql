-- Bring sale_documents + sale-files RLS to parity with Customer hardening
-- (migration `20260430100000`): use the SECURITY DEFINER helper
-- `get_user_dealership_id(auth.uid())` instead of a direct subquery on
-- `profiles`. Two reasons:
--   1) Customer parity — same gate everywhere makes future audits cheap.
--   2) Robustness — if `profiles` RLS ever tightens to deny self-SELECT
--      under some edge case (e.g. soft-deleted user), the subquery returns
--      NULL and `dealership_id = NULL` evaluates UNKNOWN, silently denying
--      the operation with an opaque error. SECURITY DEFINER bypasses
--      profiles RLS, so the gate keeps working.
--
-- Net effect: same security boundary, less brittle.

DROP POLICY IF EXISTS sale_documents_select ON public.sale_documents;
DROP POLICY IF EXISTS sale_documents_insert ON public.sale_documents;
DROP POLICY IF EXISTS sale_documents_update ON public.sale_documents;
DROP POLICY IF EXISTS sale_documents_delete ON public.sale_documents;

CREATE POLICY sale_documents_select
  ON public.sale_documents FOR SELECT
  TO authenticated
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY sale_documents_insert
  ON public.sale_documents FOR INSERT
  TO authenticated
  WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY sale_documents_update
  ON public.sale_documents FOR UPDATE
  TO authenticated
  USING (dealership_id = public.get_user_dealership_id(auth.uid()))
  WITH CHECK (dealership_id = public.get_user_dealership_id(auth.uid()));

CREATE POLICY sale_documents_delete
  ON public.sale_documents FOR DELETE
  TO authenticated
  USING (dealership_id = public.get_user_dealership_id(auth.uid()));

-- Storage policies: same swap on `storage.objects` for the sale-files bucket.

DROP POLICY IF EXISTS sale_files_select ON storage.objects;
DROP POLICY IF EXISTS sale_files_insert ON storage.objects;
DROP POLICY IF EXISTS sale_files_update ON storage.objects;
DROP POLICY IF EXISTS sale_files_delete ON storage.objects;

CREATE POLICY sale_files_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = public.get_user_dealership_id(auth.uid())::text
  );

CREATE POLICY sale_files_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = public.get_user_dealership_id(auth.uid())::text
  );

CREATE POLICY sale_files_update
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = public.get_user_dealership_id(auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = public.get_user_dealership_id(auth.uid())::text
  );

CREATE POLICY sale_files_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'sale-files'
    AND (storage.foldername(name))[1] = public.get_user_dealership_id(auth.uid())::text
  );
