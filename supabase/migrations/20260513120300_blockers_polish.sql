-- =============================================================================
-- Block-rules polish (user feedback 2026-05-13 post-live)
--
-- 1. Active reservations on the customer/car become BLOCKERS (user must release
--    them explicitly before deleting). Past reservations (released_at NOT NULL)
--    stay in cascade as before.
-- 2. Tasks linked to the customer are now explicitly cascade-deleted by
--    `delete_customer_cascade` (was SET NULL via FK — left orphan rows).
-- 3. `get_customer_delete_impact` drops the `activity_entries` field (audit
--    log is implementation detail; not user-meaningful in the dialog) and
--    adds `tasks` count so the cascade preview lists them.
-- =============================================================================

BEGIN;

-- ── get_customer_delete_blockers (add active reservations) ──────────────────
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

    UNION ALL

    -- Active reservations — must be released explicitly first.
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

-- ── get_car_delete_blockers (add active reservations) ───────────────────────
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

-- ── delete_customer_cascade (also delete tasks) ─────────────────────────────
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
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id),
    'notes',              (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations',       (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id),
    'tasks',              (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id)
  );

  -- Tasks have FK SET NULL — wipe them explicitly so they go with the customer
  -- (user expectation: "sarcinile se șterg automat cu clientul").
  DELETE FROM public.tasks WHERE related_customer_id = p_customer_id;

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

-- ── get_customer_delete_impact (drop activity_entries, add tasks) ───────────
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
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id),
    'notes',              (SELECT COUNT(*) FROM public.customer_notes WHERE customer_id = p_customer_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE customer_id = p_customer_id),
    'reservations_past',  (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id AND released_at IS NOT NULL),
    'tasks',              (SELECT COUNT(*) FROM public.tasks WHERE related_customer_id = p_customer_id)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_delete_impact(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
