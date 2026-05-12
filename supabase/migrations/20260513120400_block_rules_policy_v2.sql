-- =============================================================================
-- Block-rules policy v2 (user feedback 2026-05-13 second pass).
--
-- Switches several "all = blocker" rules to "active-only = blocker" so the
-- dialog stops complaining about historical records. Adds customer/car
-- documents (file uploads) as blockers since they hold personal data
-- (CI scan, ID copy) and should be deleted explicitly. Lost (`pierdut`)
-- sales stay as blockers — user prefers explicit deletion via /vanzari.
--
-- Policy summary:
--   • Test drives ACTIVE (status='scheduled') = BLOCKER; inactive cascade.
--     (`in_progress` status was already removed from the enum in
--     20260319200001, so this is just `status = 'scheduled'`.)
--   • Tasks ACTIVE (pending/in_progress/overdue) = BLOCKER; completed/
--     cancelled cascade.
--   • Customer/Car documents = BLOCKER (was cascade).
--   • Active reservations = BLOCKER (unchanged).
--   • Sales, contracts, ANAF invoices, active service orders =
--     BLOCKER (unchanged).
--
-- delete_customer_cascade must now explicitly DELETE inactive test_drives
-- (FK is RESTRICT on customer_id, so cascade-delete would otherwise fail)
-- and tasks (FK SET NULL would leave orphans — user wants them gone with
-- the customer).
-- =============================================================================

BEGIN;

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
    -- Sales (any status — including pierdut, user wants explicit deletion).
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

    -- Contracts (any active, not soft-deleted).
    SELECT
      'contract'::text,
      ct.id::text,
      COALESCE(NULLIF(ct.contract_number, ''),
        INITCAP(REPLACE(COALESCE(ct.contract_type, 'document'), '_', ' '))) ||
        COALESCE(' · ' || NULLIF(ca2.make || ' ' || ca2.model, ' '), '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.cars ca2 ON ca2.id = ct.car_id
    WHERE ct.customer_id = p_customer_id AND ct.deleted_at IS NULL

    UNION ALL

    -- ANAF invoices (any, 10-year retention).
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

    -- Test drives — ONLY `scheduled` blocks. Other statuses (completed/
    -- cancelled/no_show) cascade silently.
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

    -- Active reservations.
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
    WHERE r.customer_id = p_customer_id AND r.released_at IS NULL

    UNION ALL

    -- Active tasks (pending/in_progress/overdue).
    SELECT
      'task'::text,
      t.id::text,
      'Sarcină · ' || COALESCE(NULLIF(t.title, ''), '#' || SUBSTRING(t.id::text FROM 1 FOR 8)) AS label,
      '/sarcini/' || t.id::text,
      NULL::text,
      6
    FROM public.tasks t
    WHERE t.related_customer_id = p_customer_id
      AND t.status IN ('pending', 'in_progress', 'overdue')

    UNION ALL

    -- Customer documents (file uploads — CI scan, ID copy, etc.).
    -- Personal data; user must delete explicitly.
    SELECT
      'customer_document'::text,
      cd.id::text,
      'Document · ' || COALESCE(NULLIF(cd.description, ''), cd.file_name) AS label,
      '/clienti/' || cd.customer_id::text || '#documente',
      NULL::text,
      7
    FROM public.customer_documents cd
    WHERE cd.customer_id = p_customer_id
  )
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('entity_type', entity_type, 'id', id, 'label', label, 'route', route, 'hint', hint) ORDER BY sort_group, label),
    '[]'::jsonb
  )
  INTO v_blockers FROM all_blockers;

  RETURN v_blockers;
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_delete_blockers(UUID) TO authenticated;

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

    SELECT
      'contract'::text,
      ct.id::text,
      COALESCE(NULLIF(ct.contract_number, ''),
        INITCAP(REPLACE(COALESCE(ct.contract_type, 'document'), '_', ' '))) ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c2.first_name, '') || ' ' || COALESCE(c2.last_name, '')), ''), ' · ' || c2.company_name, '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.customers c2 ON c2.id = ct.customer_id
    WHERE ct.car_id = p_car_id AND ct.deleted_at IS NULL

    UNION ALL

    -- Test drives — only scheduled blocks.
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
    WHERE td.car_id = p_car_id AND td.status = 'scheduled'

    UNION ALL

    SELECT
      'service_order'::text,
      so.id::text,
      'Comandă service ' || COALESCE(so.order_number, so.id::text) AS label,
      '/service/' || so.id::text,
      NULL::text,
      4
    FROM public.service_orders so
    WHERE so.car_id = p_car_id AND so.deleted_at IS NULL

    UNION ALL

    SELECT
      'reservation'::text,
      r.id::text,
      'Rezervare activă' ||
        COALESCE(' · ' || NULLIF(TRIM(COALESCE(c4.first_name, '') || ' ' || COALESCE(c4.last_name, '')), ''), ' · ' || c4.company_name, '') AS label,
      '/clienti/' || r.customer_id::text,
      'eliberează rezervarea din pagina mașinii întâi',
      5
    FROM public.car_reservations r
    LEFT JOIN public.customers c4 ON c4.id = r.customer_id
    WHERE r.car_id = p_car_id AND r.released_at IS NULL

    UNION ALL

    -- Car documents (file uploads on the car — RAR, fisă tehnică, etc.).
    SELECT
      'car_document'::text,
      cd.id::text,
      'Document · ' || COALESCE(NULLIF(cd.description, ''), cd.file_name) AS label,
      '/masini/' || cd.car_id::text || '#documente',
      NULL::text,
      6
    FROM public.car_documents cd
    WHERE cd.car_id = p_car_id AND cd.deleted_at IS NULL
  )
  SELECT COALESCE(
    jsonb_agg(jsonb_build_object('entity_type', entity_type, 'id', id, 'label', label, 'route', route, 'hint', hint) ORDER BY sort_group, label),
    '[]'::jsonb
  )
  INTO v_blockers FROM all_blockers;

  RETURN v_blockers;
END;
$$;

REVOKE ALL ON FUNCTION public.get_car_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_car_delete_blockers(UUID) TO authenticated;

-- ── delete_customer_cascade (explicit deletes for FK SET NULL/RESTRICT) ─────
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
    'notes',              (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',  (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'tasks_inactive',     (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id AND status IN ('completed', 'cancelled')),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled')
  );

  -- Test drives: FK is RESTRICT on customer_id, so we MUST delete them
  -- before deleting the customer. At this point only inactive ones remain
  -- (active = 'scheduled' would have been a blocker).
  DELETE FROM public.test_drives WHERE customer_id = p_customer_id;

  -- Tasks: FK is SET NULL — explicitly delete so they go with the customer.
  -- Only inactive tasks remain (active were blockers).
  DELETE FROM public.tasks WHERE related_customer_id = p_customer_id;

  -- customer_documents are blockers now, so none remain. Notes / comm_logs /
  -- reservations cascade via FK on customer_id.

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

-- ── get_customer_delete_impact (cascade preview, no blockers here) ──────────
CREATE OR REPLACE FUNCTION public.get_customer_delete_impact(p_customer_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership_id UUID;
  v_result JSONB;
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

  SELECT jsonb_build_object(
    'notes',                (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs',   (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',    (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'tasks_inactive',       (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id AND status IN ('completed', 'cancelled')),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE customer_id = p_customer_id AND status <> 'scheduled')
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_delete_impact(UUID) TO authenticated;

-- ── delete_car_cascade (handle inactive test drives explicitly) ─────────────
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

  v_blockers := public.get_car_delete_blockers(p_car_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Mașina are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  v_counts := jsonb_build_object(
    'documents',           (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',               (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',              (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations_past',   (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',       (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',              (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'test_drives_inactive',(SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled')
  );

  -- Test drives on car_id are SET NULL by FK; explicitly delete the inactive
  -- ones so they go with the car (consistent with customer-side behavior).
  DELETE FROM public.test_drives WHERE car_id = p_car_id;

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

-- ── get_car_delete_impact (add test_drives_inactive) ────────────────────────
-- Existing fields preserved for backward compat with current dialog code.
CREATE OR REPLACE FUNCTION public.get_car_delete_impact(p_car_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dealership_id UUID;
  v_car_dealership_id UUID;
  v_result JSONB;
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

  SELECT jsonb_build_object(
    'documents',            (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',                (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',               (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',         (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NULL),
    'past_reservations',    (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',        (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',               (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),
    'contracts_unlinked',   (SELECT COUNT(*) FROM public.contracts WHERE car_id = p_car_id AND deleted_at IS NULL),
    'tasks_unlinked',       (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'test_drives_inactive', (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id AND status <> 'scheduled'),
    'test_drives_unlinked', 0,
    'pipeline_unlinked',    (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'trade_in_unlinked',    (SELECT COUNT(*) FROM public.sales WHERE trade_in_car_id = p_car_id),
    'incidents_unlinked',   (SELECT COUNT(*) FROM public.test_drive_incidents WHERE car_id = p_car_id),
    'activity_entries',     (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id),
    'blocking_sales',       0,
    'blocking_service_orders', 0,
    'can_delete',           TRUE
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_car_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_car_delete_impact(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
