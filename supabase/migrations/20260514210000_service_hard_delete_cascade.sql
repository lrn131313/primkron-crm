-- ============================================================================
-- Service module: hard delete + cascade preview (Slice 2 of service audit)
--
-- Product decision 2026-05-13: drop soft-delete on service orders. A deleted
-- service order is deleted everywhere — items, parts, notes, photos,
-- documents, activity-log entries — and the delete dialog must surface the
-- full cascade BEFORE the user confirms (mirrors Cars + Customer pattern).
--
-- FK landscape on service_orders (verified):
--   CASCADE — service_items, service_parts, service_notes, service_photos,
--             service_documents
--   SET NULL — test_drive_incidents.service_order_id
--   RESTRICT (default NO ACTION) — invoices.service_order_id
--     → user must storno / unlink linked invoices before deleting
--
-- Storage cleanup: per the cars audit lesson (Bug B: protect_objects_delete
-- BEFORE DELETE trigger on storage.objects raises 42501 for SQL DELETE), the
-- RPC returns the list of storage paths to the caller. The client uses the
-- Storage API (list + remove) to clean up the buckets after the DB delete.
--
-- See: project_service_audit_2026_05_13.md (closes SVC-U4, SVC-U11; the
-- soft-delete column was an artifact of the contract-style retention policy
-- that the user explicitly overrode for service).
-- ============================================================================

-- 1) Purge previously soft-deleted rows so DROP COLUMN doesn't leave tombstones.
DELETE FROM public.service_orders
WHERE deleted_at IS NOT NULL;

-- 2) Drop the soft-delete column + supporting partial index.
DROP INDEX IF EXISTS public.idx_service_orders_deleted_at;

ALTER TABLE public.service_orders
  DROP COLUMN IF EXISTS deleted_at;

-- ============================================================================
-- 3) Impact preview RPC — returns cascade counts + blockers.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_service_order_delete_impact(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_order_number text;
  v_items_count int;
  v_parts_count int;
  v_notes_count int;
  v_photos_count int;
  v_documents_count int;
  v_incidents_count int;
  v_activity_count int;
  v_blocking_invoices int;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'service order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, order_number
    INTO v_order_dealership, v_order_number
  FROM public.service_orders WHERE id = p_id;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_items_count
    FROM public.service_items WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_parts_count
    FROM public.service_parts WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_notes_count
    FROM public.service_notes WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_photos_count
    FROM public.service_photos WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_documents_count
    FROM public.service_documents WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_incidents_count
    FROM public.test_drive_incidents WHERE service_order_id = p_id;
  SELECT COUNT(*) INTO v_activity_count
    FROM public.activity_log
    WHERE entity_id = p_id AND entity_type = 'service_orders';

  -- BLOCKER: linked invoices. ON DELETE default = NO ACTION → DB would reject
  -- the delete anyway, but we want to surface this BEFORE the user confirms.
  SELECT COUNT(*) INTO v_blocking_invoices
    FROM public.invoices WHERE service_order_id = p_id;

  RETURN jsonb_build_object(
    'order_number', v_order_number,
    'cascade', jsonb_build_object(
      'items', v_items_count,
      'parts', v_parts_count,
      'notes', v_notes_count,
      'photos', v_photos_count,
      'documents', v_documents_count,
      'activity_entries', v_activity_count
    ),
    'set_null', jsonb_build_object(
      'test_drive_incidents', v_incidents_count
    ),
    'blockers', jsonb_build_object(
      'invoices', v_blocking_invoices
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_service_order_delete_impact(uuid) TO authenticated;

-- ============================================================================
-- 4) Hard-delete RPC. Tenant gate + invoice blocker + activity breadcrumb.
-- Returns the storage paths so the client can clean photos/documents buckets.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.delete_service_order_cascade(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_order_number text;
  v_car_id uuid;
  v_blocking_invoices int;
  v_photo_paths text[];
  v_document_urls text[];
  v_document_paths text[];
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'service order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- Lock the parent row + tenant-gate in one shot.
  SELECT dealership_id, order_number, car_id
    INTO v_order_dealership, v_order_number, v_car_id
  FROM public.service_orders WHERE id = p_id FOR UPDATE;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- BLOCKER: if invoices reference this order, refuse with a clear error.
  -- (DB would also reject via FK NO ACTION, but the message would be opaque.)
  SELECT COUNT(*) INTO v_blocking_invoices
    FROM public.invoices WHERE service_order_id = p_id;
  IF v_blocking_invoices > 0 THEN
    RAISE EXCEPTION
      'Există % factură/facturi legate de această comandă. Storno-ează sau dezleagă-le mai întâi.',
      v_blocking_invoices
      USING ERRCODE = 'P0001', HINT = 'BLOCKED_BY_INVOICES';
  END IF;

  -- Collect storage references BEFORE the cascade nukes the child rows.
  SELECT array_agg(storage_path) INTO v_photo_paths
    FROM public.service_photos WHERE service_order_id = p_id;

  -- For service_documents the storage_path column isn't persisted yet (see
  -- SVC-D6 in the audit register). Return file_url and let the client extract
  -- the bucket path. Keeps cleanup best-effort.
  SELECT array_agg(file_url) INTO v_document_urls
    FROM public.service_documents WHERE service_order_id = p_id;
  v_document_paths := v_document_urls;

  -- Hard-delete. Children cascade via FK ON DELETE CASCADE.
  -- test_drive_incidents.service_order_id is set to NULL by the FK.
  -- activity_log entries are not FK-linked and stay as audit trail.
  DELETE FROM public.service_orders WHERE id = p_id;

  -- Breadcrumb in activity log (after delete is fine — no FK on entity_id).
  INSERT INTO public.activity_log (
    dealership_id, user_id, car_id,
    action_type, entity_type, entity_id, description, created_at
  ) VALUES (
    v_caller_dealership, auth.uid(), v_car_id,
    'service_deleted', 'service_orders', p_id,
    'Comandă service ștearsă: ' || COALESCE(v_order_number, '(fără număr)'),
    now()
  );

  RETURN jsonb_build_object(
    'order_number', v_order_number,
    'photo_paths', COALESCE(v_photo_paths, ARRAY[]::text[]),
    'document_urls', COALESCE(v_document_paths, ARRAY[]::text[])
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_service_order_cascade(uuid) TO authenticated;
