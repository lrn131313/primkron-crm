-- ============================================================
-- Invoice delete block-rules — mirrors customer/sale RPCs.
-- ============================================================
--
-- Policy:
--   • `sent`, `accepted` → hard blocker (ANAF 10-year retention,
--     can never delete the row).
--   • Storno child invoices exist (`original_invoice_id = id`) →
--     blocker; user must delete the storno chain first.
--   • Everything else (`draft`, `xml_generated`, `cancelled`,
--     `rejected`, `error`) → allow hard delete with cascade
--     preview.
--
-- Cascade behaviour:
--   • `invoice_lines` → FK ON DELETE CASCADE auto-cleans.
--   • `invoice_notes` → FK ON DELETE CASCADE auto-cleans.
--
-- ============================================================
-- 1. get_invoice_delete_blockers
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_invoice_delete_blockers(p_invoice_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
  v_blockers JSONB;
BEGIN
  -- Tenant gate
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- ANAF-locked (sent / accepted) → never delete
    SELECT
      'invoice'::text AS entity_type,
      i.id::text AS id,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) ||
        ' · trimisă ANAF (retenție 10 ani)' AS label,
      '/facturi/' || i.id::text AS route,
      'Facturile trimise sau acceptate de ANAF nu pot fi șterse — retenție fiscală 10 ani.'::text AS hint,
      1 AS sort_group
    FROM public.invoices i
    WHERE i.id = p_invoice_id
      AND i.anaf_status IN ('sent', 'accepted')

    UNION ALL

    -- Storno child invoices (one per row)
    SELECT
      'invoice'::text,
      s.id::text,
      'Storno ' || COALESCE(s.invoice_number, s.id::text) AS label,
      '/facturi/' || s.id::text,
      NULL::text,
      2
    FROM public.invoices s
    WHERE s.original_invoice_id = p_invoice_id
      AND s.deleted_at IS NULL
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

REVOKE ALL ON FUNCTION public.get_invoice_delete_blockers(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invoice_delete_blockers(UUID) TO authenticated;

COMMENT ON FUNCTION public.get_invoice_delete_blockers(UUID) IS
  'Returns blockers preventing hard-delete of an invoice. ANAF-sent invoices (10yr retention) and storno children block; draft / cancelled / xml_generated / rejected / error are deletable.';

-- ============================================================
-- 2. get_invoice_delete_impact
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_invoice_delete_impact(p_invoice_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'lines', (SELECT COUNT(*) FROM public.invoice_lines WHERE invoice_id = p_invoice_id),
    'notes', (SELECT COUNT(*) FROM public.invoice_notes WHERE invoice_id = p_invoice_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_invoice_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_invoice_delete_impact(UUID) TO authenticated;

COMMENT ON FUNCTION public.get_invoice_delete_impact(UUID) IS
  'Returns count of rows that will cascade-delete when invoice is hard-deleted (invoice_lines, invoice_notes — both via FK ON DELETE CASCADE).';

-- ============================================================
-- 3. delete_invoice_cascade
-- ============================================================
CREATE OR REPLACE FUNCTION public.delete_invoice_cascade(p_invoice_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
  v_blockers JSONB;
BEGIN
  -- Tenant gate
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  -- Re-check blockers server-side
  v_blockers := public.get_invoice_delete_blockers(p_invoice_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'invoice has blockers — cannot delete' USING ERRCODE = '23503';
  END IF;

  -- Hard delete. FK CASCADE handles invoice_lines + invoice_notes.
  DELETE FROM public.invoices WHERE id = p_invoice_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_invoice_cascade(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_invoice_cascade(UUID) TO authenticated;

COMMENT ON FUNCTION public.delete_invoice_cascade(UUID) IS
  'Hard-deletes an invoice and cascade-linked rows (invoice_lines + invoice_notes via FK). Refuses (23503) if get_invoice_delete_blockers returns any rows. Replaces the soft-delete stub in useInvoices.';
