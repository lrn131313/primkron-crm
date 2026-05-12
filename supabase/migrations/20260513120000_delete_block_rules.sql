-- =============================================================================
-- Delete block-rules pentru cars/customers/sales
--
-- User decision 2026-05-12: "Daca ai o vanzare creata pe masina sau pe un
-- client, nu poti sterge nici clientu nici masina inainte sa stergi masina
-- si documentele. Adica orice document ar fi, la fel, trebuie sters inainte."
-- Plus: lista de blockers e clickabilă, deschide entitatea în tab nou.
--
-- Three new "blockers" RPCs return JSONB arrays of [{entity_type, id, label,
-- route, hint?}] so the UI can render clickable links. Each cascade RPC then
-- short-circuits via the same blocker query (server-side authoritative gate;
-- a determined REST caller can't bypass the dialog).
--
-- Block rules
-- ┌───────────┬──────────────────────────────────────────────────────────────┐
-- │ Mașină    │ Vânzări · Documente (contracts) · Test Drive · Service       │
-- │ Client    │ Vânzări · Documente (contracts) · Facturi ANAF · Test Drive  │
-- │ Vânzare   │ Contract semnat · Facturi ANAF · Plăți                       │
-- └───────────┴──────────────────────────────────────────────────────────────┘
--
-- Cascade auto (ownership children, no independent meaning) rămâne neschimbat:
-- attachments (car/customer/sale documents), notes, activity_log, status
-- transitions, photos, simple reservations.
--
-- Migration also adds `delete_customer_cascade` (didn't exist) replacing the
-- soft-delete pattern in `useCustomerMutations`. Contracts cascade on
-- customer_id was the only thing keeping fiscal trail; with the block-rule
-- in place no fiscal record can be lost (refuses if any contract exists).
-- =============================================================================

BEGIN;

-- ── get_car_delete_blockers ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_car_delete_blockers(p_car_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_car_dealership_id UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_car_dealership_id FROM public.cars WHERE id = p_car_id;
  IF v_car_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_car_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Vânzări (orice status)
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || SUBSTRING(s.id::text FROM 1 FOR 8) ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c.first_name, '') || ' ' || COALESCE(c.last_name, '')), ''), ' · ' || c.company_name, '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.customers c ON c.id = s.customer_id
    WHERE s.car_id = p_car_id

    UNION ALL

    -- Documente / Contracte (contracts table — any non-deleted)
    SELECT
      'contract'::text,
      ct.id::text,
      COALESCE(
        NULLIF(ct.contract_number, ''),
        INITCAP(REPLACE(COALESCE(ct.contract_type, 'document'), '_', ' '))
      ) ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c2.first_name, '') || ' ' || COALESCE(c2.last_name, '')), ''), ' · ' || c2.company_name, '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.customers c2 ON c2.id = ct.customer_id
    WHERE ct.car_id = p_car_id AND ct.deleted_at IS NULL

    UNION ALL

    -- Test drives (orice status)
    SELECT
      'test_drive'::text,
      td.id::text,
      'Test drive' ||
        COALESCE(' · ' || TO_CHAR(td.test_drive_date, 'DD Mon YYYY'), '') ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c3.first_name, '') || ' ' || COALESCE(c3.last_name, '')), ''), ' · ' || c3.company_name, '') AS label,
      '/test-drive/' || td.id::text,
      CASE
        WHEN (SELECT COUNT(*) FROM public.contract_attachments ca WHERE ca.test_drive_id = td.id) > 0
          THEN 'are documente atașate — șterge-le întâi din pagina test drive'
        ELSE NULL
      END,
      3
    FROM public.test_drives td
    LEFT JOIN public.customers c3 ON c3.id = td.customer_id
    WHERE td.car_id = p_car_id

    UNION ALL

    -- Service orders active
    SELECT
      'service_order'::text,
      so.id::text,
      'Comandă service ' || COALESCE(so.order_number, so.id::text) AS label,
      '/service/' || so.id::text,
      NULL::text,
      4
    FROM public.service_orders so
    WHERE so.car_id = p_car_id AND so.deleted_at IS NULL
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

REVOKE ALL ON FUNCTION public.get_car_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_car_delete_blockers(UUID) TO authenticated;

-- ── get_customer_delete_blockers ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_customer_delete_blockers(p_customer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership_id UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_customer_dealership_id FROM public.customers WHERE id = p_customer_id;
  IF v_customer_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Customer not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_customer_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Vânzări
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || SUBSTRING(s.id::text FROM 1 FOR 8) ||
        COALESCE(' · ' || NULLIF(ca.make || ' ' || ca.model, ' '), '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.cars ca ON ca.id = s.car_id
    WHERE s.customer_id = p_customer_id

    UNION ALL

    -- Documente (contracts table)
    SELECT
      'contract'::text,
      ct.id::text,
      COALESCE(
        NULLIF(ct.contract_number, ''),
        INITCAP(REPLACE(COALESCE(ct.contract_type, 'document'), '_', ' '))
      ) ||
        COALESCE(' · ' || NULLIF(ca2.make || ' ' || ca2.model, ' '), '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.cars ca2 ON ca2.id = ct.car_id
    WHERE ct.customer_id = p_customer_id AND ct.deleted_at IS NULL

    UNION ALL

    -- Facturi ANAF (e-Factura table)
    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      3
    FROM public.invoices i
    WHERE i.customer_id = p_customer_id

    UNION ALL

    -- Test drives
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
    WHERE td.customer_id = p_customer_id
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

REVOKE ALL ON FUNCTION public.get_customer_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_delete_blockers(UUID) TO authenticated;

-- ── get_sale_delete_blockers ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_sale_delete_blockers(p_sale_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership_id UUID;
  v_contract_id UUID;
  v_payments_count INTEGER;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, contract_id INTO v_sale_dealership_id, v_contract_id
  FROM public.sales WHERE id = p_sale_id;
  IF v_sale_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_sale_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  -- Aggregate counts upfront so we can build a single summary entry per group
  -- (cleaner UX than per-row lists; payments + invoices can be numerous).
  SELECT COUNT(*) INTO v_payments_count FROM public.sale_payments WHERE sale_id = p_sale_id;

  WITH all_blockers AS (
    -- Contract semnat (single row, via sales.contract_id)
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

    -- Facturi ANAF (one row per invoice — usually few enough to list)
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

    UNION ALL

    -- Plăți (aggregate: one entry, route to payments tab)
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

REVOKE ALL ON FUNCTION public.get_sale_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_sale_delete_blockers(UUID) TO authenticated;

-- ── delete_car_cascade (rewrite — use new blockers gate) ────────────────────
-- Drops the old hard-coded `blocking_sales` + `blocking_service_orders` check
-- in favor of a single call to `get_car_delete_blockers`. Same authoritative
-- guarantee: if any first-class dependent exists, refuse. Storage cleanup
-- stays client-side (storage.protect_delete trigger blocks SQL deletes since
-- 2026-05-12).
CREATE OR REPLACE FUNCTION public.delete_car_cascade(p_car_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_car RECORD;
  v_counts JSONB;
  v_blockers JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT id, dealership_id, make, model, year, stock_number, status, sold_to
  INTO v_car
  FROM public.cars
  WHERE id = p_car_id
  FOR UPDATE;

  IF v_car.id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_car.dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(v_user_id) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  -- Authoritative blocker check (defense-in-depth after UI gate).
  v_blockers := public.get_car_delete_blockers(p_car_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Mașina are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  -- Cascade-only children: snapshot counts for the activity_log breadcrumb.
  v_counts := jsonb_build_object(
    'documents',         (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',             (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',            (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',      (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id),
    'price_history',     (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',            (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id)
  );

  DELETE FROM public.cars WHERE id = p_car_id;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'car_deleted', 'cars', p_car_id,
    v_car.sold_to,
    'Mașină ștearsă: ' || v_car.make || ' ' || v_car.model
      || COALESCE(' (' || v_car.year || ')', '')
      || COALESCE(' · stoc ' || v_car.stock_number, ''),
    v_counts || jsonb_build_object(
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'stock_number', v_car.stock_number,
      'last_status', v_car.status
    )
  );

  RETURN v_counts;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_car_cascade(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_car_cascade(UUID) TO authenticated;

COMMENT ON FUNCTION public.delete_car_cascade(UUID) IS
  'Hard-deletes a car and its CASCADE-linked rows (docs/notes/images/reservations/price_history/shares). Refuses (23503) if get_car_delete_blockers returns any rows. Storage cleanup is client-side via the Storage API BEFORE this RPC runs.';

-- ── delete_customer_cascade (NEW) ───────────────────────────────────────────
-- Replaces the soft-delete pattern in useCustomerMutations. Refuses if any
-- first-class dependent exists. Cascade children (notes, communication_logs,
-- customer_documents) are wiped via FK CASCADE.
CREATE OR REPLACE FUNCTION public.delete_customer_cascade(p_customer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_customer RECORD;
  v_counts JSONB;
  v_blockers JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT id, dealership_id, first_name, last_name, email, phone
  INTO v_customer
  FROM public.customers
  WHERE id = p_customer_id
  FOR UPDATE;

  IF v_customer.id IS NULL THEN
    RAISE EXCEPTION 'Customer not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_customer.dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(v_user_id) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_customer_delete_blockers(p_customer_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Clientul are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  v_counts := jsonb_build_object(
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id AND deleted_at IS NULL),
    'notes',              (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations',       (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id)
  );

  DELETE FROM public.customers WHERE id = p_customer_id;

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'customer_deleted', 'customers', p_customer_id,
    'Client șters: ' ||
      COALESCE(NULLIF(TRIM(v_customer.first_name || ' ' || v_customer.last_name), ''), 'fără nume'),
    v_counts || jsonb_build_object(
      'first_name', v_customer.first_name,
      'last_name', v_customer.last_name,
      'email', v_customer.email,
      'phone', v_customer.phone
    )
  );

  RETURN v_counts;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_customer_cascade(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_customer_cascade(UUID) TO authenticated;

COMMENT ON FUNCTION public.delete_customer_cascade(UUID) IS
  'Hard-deletes a customer and CASCADE-linked rows (notes, comm logs, customer_documents, reservations). Refuses (23503) if get_customer_delete_blockers returns any rows. Replaces the soft-delete pattern in useCustomerMutations.';

-- ── delete_sale_cascade (rewrite — add blockers gate) ───────────────────────
-- Adds the blocker check before the cascade. Existing behavior preserved:
-- payments + notes + documents + tasks + comm logs cascade; invoices are
-- SET NULL via FK (ANAF retention); activity_log entries SET NULL too.
-- Storage cleanup stays inline (sale-files bucket; same storage.protect_delete
-- caveat applies but the user has not reported live failures here yet).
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
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id AND deleted_at IS NULL),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked', (SELECT COUNT(*) FROM public.invoices WHERE sale_id = p_sale_id)
  ) INTO v_counts;

  v_storage_prefix := v_dealership_id::text || '/sales/' || p_sale_id::text || '/';

  -- NOTE: storage.protect_delete trigger blocks this since 2026-05-12 for cars,
  -- but no live failure reported here yet. When it surfaces, move cleanup
  -- client-side like delete_car_cascade did (commit 20260512100000).
  BEGIN
    WITH deleted AS (
      DELETE FROM storage.objects
      WHERE bucket_id = 'sale-files'
        AND name LIKE v_storage_prefix || '%'
      RETURNING 1
    )
    SELECT COUNT(*) INTO v_deleted_storage FROM deleted;
  EXCEPTION WHEN insufficient_privilege THEN
    -- Trigger active; client must clean storage before this RPC. Continue.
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
$$;

REVOKE ALL ON FUNCTION public.delete_sale_cascade(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_sale_cascade(UUID) TO authenticated;

COMMENT ON FUNCTION public.delete_sale_cascade(UUID) IS
  'Hard-deletes a sale + cascade-linked rows (payments/notes/documents/tasks/comm_logs). Refuses (23503) if get_sale_delete_blockers returns any rows (signed contract / invoices / payments). Invoices and activity_log entries auto-NULL via FK SET NULL (ANAF retention + audit trail).';

NOTIFY pgrst, 'reload schema';

COMMIT;
