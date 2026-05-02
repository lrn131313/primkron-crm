-- Hotfix: get_sale_delete_impact + delete_sale_cascade referenced
-- `sale_documents.deleted_at` which was dropped by 20260501230000
-- (documents went hard-delete). Both RPCs failed with 42703.
-- Drop the filter — every row in sale_documents is already a "live" upload.

CREATE OR REPLACE FUNCTION public.get_sale_delete_impact(p_sale_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership_id UUID;
  v_result JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_sale_dealership_id
  FROM public.sales WHERE id = p_sale_id;

  IF v_sale_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked', (SELECT COUNT(*) FROM public.invoices WHERE sale_id = p_sale_id),
    'activity_entries', (SELECT COUNT(*) FROM public.activity_log WHERE sale_id = p_sale_id)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_sale_cascade(p_sale_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_sale RECORD;
  v_counts JSONB;
  v_storage_prefix TEXT;
  v_deleted_storage INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT id, dealership_id, customer_id, car_id, status
  INTO v_sale
  FROM public.sales
  WHERE id = p_sale_id;

  IF v_sale.id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale.dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked', (SELECT COUNT(*) FROM public.invoices WHERE sale_id = p_sale_id)
  ) INTO v_counts;

  v_storage_prefix := v_dealership_id::text || '/sales/' || p_sale_id::text || '/';

  WITH deleted AS (
    DELETE FROM storage.objects
    WHERE bucket_id = 'sale-files'
      AND name LIKE v_storage_prefix || '%'
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_deleted_storage FROM deleted;

  DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;
  DELETE FROM public.communication_logs WHERE sale_id = p_sale_id;

  DELETE FROM public.sales WHERE id = p_sale_id;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'sale_deleted', 'sales', p_sale_id,
    v_sale.customer_id, v_sale.car_id,
    'Vânzare ștearsă (' || v_sale.status || ')',
    v_counts || jsonb_build_object('storage_objects', v_deleted_storage)
  );

  RETURN v_counts || jsonb_build_object('storage_objects', v_deleted_storage);
END;
$$;

NOTIFY pgrst, 'reload schema';
