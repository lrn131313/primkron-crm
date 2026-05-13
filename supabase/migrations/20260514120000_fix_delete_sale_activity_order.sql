-- ============================================================
-- Hotfix: delete_sale_cascade — INSERT activity_log BEFORE DELETE sales.
--
-- Live failure: "insert or update on table activity_log violates foreign
-- key constraint activity_log_sale_id_fkey" (23503).
--
-- Root cause: BEFORE INSERT trigger `_set_activity_log_sale_id` auto-sets
-- NEW.sale_id := NEW.entity_id when NEW.entity_type IN ('sale','sales').
-- The previous RPC ordering DELETEd sales first, then INSERTed activity_log
-- — by that time the sale row was gone, so the FK (sales.id) failed.
--
-- Fix: insert audit row first; ON DELETE SET NULL on the FK then nulls
-- the column when DELETE FROM sales fires.
-- ============================================================

CREATE OR REPLACE FUNCTION public.delete_sale_cascade(p_sale_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_sale RECORD;
  v_counts JSONB;
  v_blockers JSONB;
  v_storage_prefix TEXT;
  v_deleted_storage INTEGER := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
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

  v_blockers := public.get_sale_delete_blockers(p_sale_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Vânzarea are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked',
      (SELECT COUNT(*) FROM public.invoices
       WHERE sale_id = p_sale_id AND deleted_at IS NULL)
  ) INTO v_counts;

  v_storage_prefix := v_dealership_id::text || '/sales/' || p_sale_id::text || '/';

  BEGIN
    WITH deleted AS (
      DELETE FROM storage.objects
      WHERE bucket_id = 'sale-files'
        AND name LIKE v_storage_prefix || '%'
      RETURNING 1
    )
    SELECT COUNT(*) INTO v_deleted_storage FROM deleted;
  EXCEPTION WHEN insufficient_privilege THEN
    v_deleted_storage := -1;
  END;

  -- ── AUDIT FIRST, then DELETE ────────────────────────────────────────────
  -- trg_activity_log_set_sale_id auto-populates activity_log.sale_id when
  -- entity_type IN ('sale','sales'). Inserting BEFORE the DELETE keeps the
  -- FK reference valid; ON DELETE SET NULL nulls it once the sale is gone.
  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'sale_deleted', 'sales', p_sale_id,
    v_sale.customer_id, v_sale.car_id,
    'Vânzare ștearsă (' || v_sale.status || ')',
    v_counts || jsonb_build_object('storage_objects', v_deleted_storage)
  );

  DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;
  DELETE FROM public.communication_logs WHERE sale_id = p_sale_id;
  DELETE FROM public.sales WHERE id = p_sale_id;

  RETURN v_counts || jsonb_build_object('storage_objects', v_deleted_storage);
END;
$function$;
