-- =============================================================================
-- delete_car_cascade — drop SQL-side storage cleanup (Bug B 2026-05-12).
--
-- Live test on 2026-05-11 (Alfa Romeo SDADASDA) surfaced that Supabase now
-- ships a BEFORE DELETE trigger on storage.objects (`protect_objects_delete`
-- → storage.protect_delete()) which rejects any direct SQL delete with
-- 42501 / "Direct deletion from storage tables is not allowed. Use the
-- Storage API instead." The 20260511130000 RPC tries to DELETE FROM
-- storage.objects directly → entire transaction rolls back → the car
-- doesn't get deleted at all.
--
-- Fix: remove the SQL-side storage cleanup from the RPC and move it to the
-- client (uses supabase.storage.from().list/remove which goes through the
-- supported Storage API). The RPC keeps every other guarantee:
--   * tenant gate (INV-54)
--   * RESTRICT blocker re-check (concurrent sale/service safety)
--   * row lock (FOR UPDATE)
--   * cascade row counts in activity_log
--   * single atomic DELETE FROM cars (FK CASCADE handles dependents)
--
-- Risk profile: client deletes storage objects FIRST, then calls this RPC.
-- If the RPC fails (RESTRICT block, race, etc.), storage is already cleared
-- but the DB row stays. That's the same orphan window the OLD soft-delete
-- pattern already had, and small in practice — RESTRICT checks ran client-
-- side via get_car_delete_impact before the dialog confirms. Worst case:
-- a manual re-list from Sentry breadcrumb; no data corruption.
--
-- The same trigger is also affecting delete_sale_cascade
-- (20260502120000) and delete_contract_with_cascade (20260509170000), but
-- the user has not reported live failures there yet — fix them only when
-- we live-test those flows (separate migrations).
-- =============================================================================

BEGIN;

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

  -- ── The actual DELETE ────────────────────────────────────────────────
  -- FK CASCADE drops car_documents/car_images/car_notes/car_price_history/
  -- car_reservations/car_shares. FK SET NULL preserves contracts, tasks,
  -- test_drives, pipeline, sales.trade_in_car_id, test_drive_incidents,
  -- and activity_log.
  --
  -- Storage cleanup is now done CLIENT-SIDE (via the Storage API) BEFORE
  -- this RPC runs, because storage.protect_delete() blocks SQL deletes.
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
  'Hard-deletes a car and its CASCADE-linked rows (docs/notes/images/reservations/price_history/shares). Records that have SET NULL FKs (contracts, sales.trade_in, pipeline, tasks, test_drives, activity_log) survive with the car_id NULLed. RESTRICTS deletion if active sales or service orders exist. Tenant-gated (INV-54). Storage cleanup is done client-side via the Storage API BEFORE this RPC runs (storage.protect_delete trigger blocks SQL deletes from storage.objects since 2026-05).';

NOTIFY pgrst, 'reload schema';

COMMIT;
