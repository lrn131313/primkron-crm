-- =============================================================================
-- Cars hard-delete cascade (replaces soft-delete via deleted_at).
--
-- User decision 2026-05-11: "O masina stearsa, e stearsa de tot, hard delete."
-- Plus: confirmation dialog must show what cascades (docs, notes, reservations,
-- test drives, etc.).
--
-- FK landscape on cars (see audit 2026-05-11):
--   CASCADE  — car_documents, car_images, car_notes, car_price_history,
--              car_reservations, car_shares (rows auto-deleted)
--   SET NULL — activity_log, contracts, sales.trade_in_car_id, sales_pipeline,
--              tasks.related_car_id, test_drive_incidents, test_drives
--   RESTRICT — sales.car_id, service_orders.car_id  (block deletion until
--              cleared by the user)
--
-- Two RPCs (canonical pattern from delete_sale_cascade / delete_contract_with_cascade):
--   * get_car_delete_impact(p_car_id)  — preview JSON for the dialog
--   * delete_car_cascade(p_car_id)     — the actual transaction
--
-- Both gate via auth.uid() → profiles.dealership_id (INV-54), bypassable by
-- saas_admin.
-- =============================================================================

BEGIN;

-- ── 1. Wipe any currently soft-deleted rows (transition) ───────────────────
-- These are the rows the old code accumulated via .update({deleted_at}). With
-- hard delete as the going-forward model, they no longer serve a purpose;
-- the FK CASCADE on the dependent tables will clean their related rows too.
DELETE FROM public.cars WHERE deleted_at IS NOT NULL;

-- ── 2. Impact preview RPC ──────────────────────────────────────────────────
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
  v_active_sales INTEGER;
  v_active_service INTEGER;
BEGIN
  -- Tenant gate (INV-54).
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_car_dealership_id
  FROM public.cars WHERE id = p_car_id;

  IF v_car_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Car not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_car_dealership_id <> v_dealership_id
     AND NOT public.is_saas_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  -- Counts that block deletion (RESTRICT FKs).
  SELECT COUNT(*) INTO v_active_sales
  FROM public.sales WHERE car_id = p_car_id;

  SELECT COUNT(*) INTO v_active_service
  FROM public.service_orders WHERE car_id = p_car_id AND deleted_at IS NULL;

  v_result := jsonb_build_object(
    -- CASCADE (deleted with the car)
    'documents',         (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',             (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',            (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',      (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NULL),
    'past_reservations', (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id AND released_at IS NOT NULL),
    'price_history',     (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',            (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id),

    -- SET NULL (kept, link removed)
    'contracts_unlinked',     (SELECT COUNT(*) FROM public.contracts WHERE car_id = p_car_id AND deleted_at IS NULL),
    'tasks_unlinked',         (SELECT COUNT(*) FROM public.tasks WHERE related_car_id = p_car_id),
    'test_drives_unlinked',   (SELECT COUNT(*) FROM public.test_drives WHERE car_id = p_car_id),
    'pipeline_unlinked',      (SELECT COUNT(*) FROM public.sales_pipeline WHERE car_id = p_car_id),
    'trade_in_unlinked',      (SELECT COUNT(*) FROM public.sales WHERE trade_in_car_id = p_car_id),
    'incidents_unlinked',     (SELECT COUNT(*) FROM public.test_drive_incidents WHERE car_id = p_car_id),
    'activity_entries',       (SELECT COUNT(*) FROM public.activity_log WHERE car_id = p_car_id),

    -- BLOCKERS (RESTRICT FKs)
    'blocking_sales',         v_active_sales,
    'blocking_service_orders', v_active_service,
    'can_delete',             (v_active_sales = 0 AND v_active_service = 0)
  );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_car_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_car_delete_impact(UUID) TO authenticated;

-- ── 3. Hard delete RPC ─────────────────────────────────────────────────────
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
  v_storage_prefix TEXT;
  v_deleted_image_objects INTEGER := 0;
  v_deleted_doc_objects INTEGER := 0;
  v_blocking_sales INTEGER;
  v_blocking_service INTEGER;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = v_user_id;

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  -- Lock the car row so concurrent operations can't sneak in between
  -- the FK-restriction check and the DELETE.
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

  -- Re-check the RESTRICT blockers inside the transaction. The dialog
  -- already enforces this on the client, but a determined caller could
  -- bypass the dialog — keep the gate authoritative server-side.
  SELECT COUNT(*) INTO v_blocking_sales
  FROM public.sales WHERE car_id = p_car_id;

  IF v_blocking_sales > 0 THEN
    RAISE EXCEPTION 'Mașina are % vânzări asociate. Anulează vânzările întâi.', v_blocking_sales
      USING ERRCODE = '23503';
  END IF;

  SELECT COUNT(*) INTO v_blocking_service
  FROM public.service_orders WHERE car_id = p_car_id AND deleted_at IS NULL;

  IF v_blocking_service > 0 THEN
    RAISE EXCEPTION 'Mașina are % comenzi service active. Finalizează-le întâi.', v_blocking_service
      USING ERRCODE = '23503';
  END IF;

  -- Snapshot the cascade counts for the activity_log entry + return payload.
  v_counts := jsonb_build_object(
    'documents',         (SELECT COUNT(*) FROM public.car_documents WHERE car_id = p_car_id AND deleted_at IS NULL),
    'notes',             (SELECT COUNT(*) FROM public.car_notes WHERE car_id = p_car_id),
    'images',            (SELECT COUNT(*) FROM public.car_images WHERE car_id = p_car_id),
    'reservations',      (SELECT COUNT(*) FROM public.car_reservations WHERE car_id = p_car_id),
    'price_history',     (SELECT COUNT(*) FROM public.car_price_history WHERE car_id = p_car_id),
    'shares',            (SELECT COUNT(*) FROM public.car_shares WHERE car_id = p_car_id)
  );

  -- ── Storage cleanup ──────────────────────────────────────────────────
  -- car_images bucket path: ${dealership_id}/${car_id}/...
  v_storage_prefix := v_car.dealership_id::text || '/' || p_car_id::text || '/';
  WITH deleted AS (
    DELETE FROM storage.objects
    WHERE bucket_id = 'car_images'
      AND name LIKE v_storage_prefix || '%'
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_deleted_image_objects FROM deleted;

  -- car documents stored under customer-files bucket (legacy path; Slice 3
  -- will migrate to a dedicated bucket). Path: ${dealership_id}/cars/${car_id}/...
  v_storage_prefix := v_car.dealership_id::text || '/cars/' || p_car_id::text || '/';
  WITH deleted AS (
    DELETE FROM storage.objects
    WHERE bucket_id = 'customer-files'
      AND name LIKE v_storage_prefix || '%'
    RETURNING 1
  )
  SELECT COUNT(*) INTO v_deleted_doc_objects FROM deleted;

  -- ── The actual DELETE ────────────────────────────────────────────────
  -- FK CASCADE drops car_documents/car_images/car_notes/car_price_history/
  -- car_reservations/car_shares. FK SET NULL preserves contracts, tasks,
  -- test_drives, pipeline, sales.trade_in_car_id, test_drive_incidents,
  -- and activity_log.
  DELETE FROM public.cars WHERE id = p_car_id;

  -- Final breadcrumb. No car_id (the row is gone) so we log against
  -- the customer-side feed via metadata.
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
      'storage_image_objects', v_deleted_image_objects,
      'storage_doc_objects', v_deleted_doc_objects,
      'make', v_car.make,
      'model', v_car.model,
      'year', v_car.year,
      'stock_number', v_car.stock_number,
      'last_status', v_car.status
    )
  );

  RETURN v_counts || jsonb_build_object(
    'storage_image_objects', v_deleted_image_objects,
    'storage_doc_objects', v_deleted_doc_objects
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_car_cascade(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_car_cascade(UUID) TO authenticated;

COMMENT ON FUNCTION public.delete_car_cascade(UUID) IS
  'Hard-deletes a car and its CASCADE-linked rows (docs/notes/images/reservations/price_history/shares) + storage objects. Records that have SET NULL FKs (contracts, sales.trade_in, pipeline, tasks, test_drives, activity_log) survive with the car_id NULLed. RESTRICTS deletion if active sales or service orders exist. Tenant-gated (INV-54).';

NOTIFY pgrst, 'reload schema';

COMMIT;
