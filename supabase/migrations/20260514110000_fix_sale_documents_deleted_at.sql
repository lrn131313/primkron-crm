-- ============================================================
-- Hotfix: delete_sale_cascade — sale_documents has NO deleted_at column.
-- Surfaced live (42703 "column deleted_at does not exist") when
-- trying to delete a sale through the new Andrei Popescu chain.
--
-- Also defensive: customer/sale/invoice blocker RPCs should ignore
-- soft-deleted invoices (invoices DO have deleted_at — they shouldn't
-- block delete after they've been soft-removed).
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
    -- sale_documents has NO deleted_at column — count all rows.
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
$function$;

-- ============================================================
-- Defensive: get_sale_delete_blockers — filter out soft-deleted invoices
-- (invoices.deleted_at IS NOT NULL means hard-delete pending OR already
-- soft-removed from prior soft-delete pattern). A soft-deleted invoice
-- should NOT block sale delete.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_sale_delete_blockers(p_sale_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership UUID;
  v_blockers JSONB;
  v_contract_id UUID;
  v_payments_count INT;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, contract_id INTO v_sale_dealership, v_contract_id
  FROM public.sales WHERE id = p_sale_id;
  IF v_sale_dealership IS NULL OR v_sale_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'sale not found' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_payments_count
  FROM public.sale_payments WHERE sale_id = p_sale_id;

  WITH all_blockers AS (
    -- Signed contract
    SELECT
      'contract'::text AS entity_type,
      ct.id::text AS id,
      'Contract semnat ' || COALESCE(ct.contract_number, ct.id::text) AS label,
      '/documente/' || ct.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.contracts ct
    WHERE ct.id = v_contract_id
      AND ct.status = 'signed'
      AND ct.deleted_at IS NULL

    UNION ALL

    -- Invoices (skip soft-deleted)
    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) ||
        CASE
          WHEN i.anaf_status IN ('sent', 'accepted') THEN ' · trimisă ANAF'
          ELSE ''
        END AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      2
    FROM public.invoices i
    WHERE i.sale_id = p_sale_id
      AND i.deleted_at IS NULL

    UNION ALL

    -- Payments aggregate
    SELECT
      'payments'::text,
      p_sale_id::text,
      v_payments_count || CASE WHEN v_payments_count = 1 THEN ' plată înregistrată'
                                ELSE ' plăți înregistrate' END AS label,
      '/vanzari/' || p_sale_id::text || '#plati',
      NULL::text,
      3
    WHERE v_payments_count > 0
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity_type,
        'id', id,
        'label', label,
        'route', route,
        'hint', hint
      )
      ORDER BY sort_group, label
    ),
    '[]'::jsonb
  )
  INTO v_blockers
  FROM all_blockers;

  RETURN v_blockers;
END;
$$;

-- ============================================================
-- Defensive: get_customer_delete_blockers — same filter for invoices.
-- Keep all other clauses identical to the v2 policy migration.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_customer_delete_blockers(p_customer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_customer_dealership
  FROM public.customers WHERE id = p_customer_id;
  IF v_customer_dealership IS NULL OR v_customer_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'customer not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Sales (single row each)
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || COALESCE(SUBSTRING(s.id::text, 1, 8), 'fără număr') ||
        COALESCE(' · ' || NULLIF(ca.make || ' ' || ca.model, ' '), '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.cars ca ON ca.id = s.car_id
    WHERE s.customer_id = p_customer_id AND s.deleted_at IS NULL

    UNION ALL

    -- Contracts via customer_id
    SELECT
      'contract'::text,
      ct.id::text,
      'Contract ' || COALESCE(ct.contract_number, ct.id::text) ||
        COALESCE(' · ' || NULLIF(ca2.make || ' ' || ca2.model, ' '), '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.cars ca2 ON ca2.id = ct.car_id
    WHERE ct.customer_id = p_customer_id AND ct.deleted_at IS NULL

    UNION ALL

    -- Invoices (skip soft-deleted)
    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      3
    FROM public.invoices i
    WHERE i.customer_id = p_customer_id
      AND i.deleted_at IS NULL

    UNION ALL

    -- Scheduled test drives only
    SELECT
      'test_drive'::text,
      td.id::text,
      'Test drive' ||
        COALESCE(' · ' || TO_CHAR(td.test_drive_date, 'DD Mon YYYY'), '') ||
        COALESCE(' · ' || NULLIF(ca3.make || ' ' || ca3.model, ' '), '') AS label,
      '/test-drive/' || td.id::text,
      CASE
        WHEN (SELECT COUNT(*) FROM public.contract_attachments ca_att WHERE ca_att.test_drive_id = td.id) > 0
          THEN 'are documente atașate — șterge-le întâi din pagina test drive'
        ELSE NULL
      END,
      4
    FROM public.test_drives td
    LEFT JOIN public.cars ca3 ON ca3.id = td.car_id
    WHERE td.customer_id = p_customer_id AND td.status = 'scheduled'

    UNION ALL

    -- Active reservations
    SELECT
      'reservation'::text,
      r.id::text,
      'Rezervare activă' ||
        COALESCE(' · ' || NULLIF(ca4.make || ' ' || ca4.model, ' '), '') AS label,
      '/masini/' || r.car_id::text,
      'eliberează rezervarea din pagina mașinii întâi',
      5
    FROM public.car_reservations r
    LEFT JOIN public.cars ca4 ON ca4.id = r.car_id
    WHERE r.reserved_by = p_customer_id AND r.released_at IS NULL

    UNION ALL

    -- Active tasks
    SELECT
      'task'::text,
      t.id::text,
      'Sarcină' ||
        COALESCE(' · ' || NULLIF(t.title, ''), '') AS label,
      '/sarcini/' || t.id::text,
      NULL::text,
      6
    FROM public.tasks t
    WHERE t.related_customer_id = p_customer_id
      AND t.status IN ('pending', 'in_progress', 'overdue')
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity_type,
        'id', id,
        'label', label,
        'route', route,
        'hint', hint
      )
      ORDER BY sort_group, label
    ),
    '[]'::jsonb
  )
  INTO v_blockers
  FROM all_blockers;

  RETURN v_blockers;
END;
$$;
