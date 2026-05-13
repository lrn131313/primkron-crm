-- ============================================================================
-- Service module: drop `internal_notes` column (SVC-Q1)
--
-- Background: migration 20260311120000 created `service_notes` and seeded it
-- from `service_orders.internal_notes`. The column stayed in place. Every
-- subsequent UPDATE to internal_notes was NOT mirrored into service_notes,
-- so the two data sources drift. Worse:
--   - the form schema has an `internal_notes` field that no UI exposes,
--   - the CSV export still reads the legacy column,
--   - the addOrder.onSuccess side-inserts the value into service_notes,
--     creating a duplicate at create time.
--
-- The user-visible contract is: notes go in the Notes tab (service_notes).
-- This migration removes the residual column, after one more best-effort
-- backfill for any UPDATEs that landed after the original 20260311120000
-- migration and never made it to service_notes.
-- ============================================================================

-- 1) Best-effort backfill: copy non-empty internal_notes into service_notes
--    when there's no service_notes row whose content matches verbatim.
INSERT INTO public.service_notes (
  service_order_id, content, created_by, dealership_id, created_at
)
SELECT
  so.id, trim(so.internal_notes), so.created_by, so.dealership_id, COALESCE(so.updated_at, so.created_at)
FROM public.service_orders so
WHERE so.internal_notes IS NOT NULL
  AND length(trim(so.internal_notes)) > 0
  AND NOT EXISTS (
    SELECT 1 FROM public.service_notes sn
    WHERE sn.service_order_id = so.id
      AND trim(sn.content) = trim(so.internal_notes)
  );

-- 2) Drop the column.
ALTER TABLE public.service_orders
  DROP COLUMN IF EXISTS internal_notes;

-- 3) Refresh the create / update RPCs without internal_notes in the
--    INSERT / allow-list.
CREATE OR REPLACE FUNCTION public.create_service_order_atomic(
  p_order jsonb,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_parts jsonb DEFAULT '[]'::jsonb,
  p_dealership_id uuid DEFAULT NULL,
  p_created_by uuid DEFAULT NULL
)
RETURNS public.service_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_creator uuid;
  v_car_id uuid;
  v_branch_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_dealership_id IS NULL THEN
    RAISE EXCEPTION 'dealership_id is required';
  END IF;

  v_creator := auth.uid();
  IF v_creator IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = v_creator;
  IF v_caller_dealership IS NULL OR v_caller_dealership <> p_dealership_id THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership'
      USING ERRCODE = '42501';
  END IF;

  v_car_id      := NULLIF(p_order->>'car_id', '')::uuid;
  v_branch_id   := NULLIF(p_order->>'branch_id', '')::uuid;
  v_mechanic_id := NULLIF(p_order->>'mechanic_id', '')::uuid;

  IF v_car_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.cars
    WHERE id = v_car_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'car_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
    END IF;
  END IF;

  IF v_branch_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.branches
    WHERE id = v_branch_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'branch_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_BRANCH_ID';
    END IF;
  END IF;

  IF v_mechanic_id IS NOT NULL THEN
    SELECT 1 INTO v_count FROM public.profiles
    WHERE id = v_mechanic_id AND dealership_id = p_dealership_id;
    IF v_count IS NULL THEN
      RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
        USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
    END IF;
  END IF;

  INSERT INTO public.service_orders (
    dealership_id, created_by, branch_id,
    car_id, mechanic_id, mechanic_text,
    title,
    status, priority,
    reception_date, estimated_completion, completed_at,
    km_at_reception,
    client_request,
    warranty_until,
    currency, exchange_rate,
    order_number
  )
  VALUES (
    p_dealership_id,
    v_creator,
    v_branch_id,
    v_car_id,
    v_mechanic_id,
    p_order->>'mechanic_text',
    p_order->>'title',
    COALESCE(p_order->>'status', 'scheduled'),
    COALESCE(p_order->>'priority', 'normal'),
    COALESCE(NULLIF(p_order->>'reception_date', '')::timestamptz, now()),
    NULLIF(p_order->>'estimated_completion', '')::timestamptz,
    NULLIF(p_order->>'completed_at', '')::timestamptz,
    NULLIF(p_order->>'km_at_reception', '')::int,
    p_order->>'client_request',
    NULLIF(p_order->>'warranty_until', '')::timestamptz,
    COALESCE(p_order->>'currency', 'RON'),
    NULLIF(p_order->>'exchange_rate', '')::numeric,
    ''
  )
  RETURNING * INTO v_order;

  IF jsonb_array_length(p_items) > 0 THEN
    INSERT INTO public.service_items (
      service_order_id, description, item_type,
      quantity, unit_price, total_price, sort_order
    )
    SELECT
      v_order.id,
      elem->>'description',
      COALESCE(elem->>'item_type', 'labor'),
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
  END IF;

  IF jsonb_array_length(p_parts) > 0 THEN
    INSERT INTO public.service_parts (
      service_order_id, part_name, part_number,
      quantity, unit_price, total_price,
      supplier, sort_order
    )
    SELECT
      v_order.id,
      elem->>'part_name',
      elem->>'part_number',
      COALESCE((elem->>'quantity')::numeric, 1),
      COALESCE((elem->>'unit_price')::numeric, 0),
      COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
      elem->>'supplier',
      COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
    FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = v_order.id;
  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_service_order_atomic(jsonb, jsonb, jsonb, uuid, uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.update_service_order_atomic(
  p_id uuid,
  p_updates jsonb,
  p_items jsonb DEFAULT NULL,
  p_parts jsonb DEFAULT NULL
)
RETURNS public.service_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.service_orders;
  v_caller_dealership uuid;
  v_order_dealership uuid;
  v_car_id uuid;
  v_branch_id uuid;
  v_mechanic_id uuid;
  v_count int;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'order id is required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_order_dealership
  FROM public.service_orders WHERE id = p_id;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized or order not found' USING ERRCODE = '42501';
  END IF;

  IF p_updates ? 'status' THEN
    RAISE EXCEPTION 'status must be changed via change_service_status RPC'
      USING ERRCODE = '42501', HINT = 'SERVICE_STATUS_USE_RPC';
  END IF;

  IF p_updates ? 'car_id' THEN
    v_car_id := NULLIF(p_updates->>'car_id', '')::uuid;
    IF v_car_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.cars
      WHERE id = v_car_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'car_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_CAR_ID';
      END IF;
    END IF;
  END IF;

  IF p_updates ? 'branch_id' THEN
    v_branch_id := NULLIF(p_updates->>'branch_id', '')::uuid;
    IF v_branch_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.branches
      WHERE id = v_branch_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'branch_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_BRANCH_ID';
      END IF;
    END IF;
  END IF;

  IF p_updates ? 'mechanic_id' THEN
    v_mechanic_id := NULLIF(p_updates->>'mechanic_id', '')::uuid;
    IF v_mechanic_id IS NOT NULL THEN
      SELECT 1 INTO v_count FROM public.profiles
      WHERE id = v_mechanic_id AND dealership_id = v_caller_dealership;
      IF v_count IS NULL THEN
        RAISE EXCEPTION 'mechanic_id does not belong to this dealership'
          USING ERRCODE = '42501', HINT = 'FOREIGN_MECHANIC_ID';
      END IF;
    END IF;
  END IF;

  UPDATE public.service_orders SET
    car_id               = CASE WHEN p_updates ? 'car_id'
                                THEN NULLIF(p_updates->>'car_id', '')::uuid
                                ELSE car_id END,
    mechanic_id          = CASE WHEN p_updates ? 'mechanic_id'
                                THEN NULLIF(p_updates->>'mechanic_id', '')::uuid
                                ELSE mechanic_id END,
    mechanic_text        = CASE WHEN p_updates ? 'mechanic_text'
                                THEN p_updates->>'mechanic_text'
                                ELSE mechanic_text END,
    title                = CASE WHEN p_updates ? 'title'
                                THEN p_updates->>'title'
                                ELSE title END,
    priority             = CASE WHEN p_updates ? 'priority'
                                THEN p_updates->>'priority'
                                ELSE priority END,
    reception_date       = CASE WHEN p_updates ? 'reception_date'
                                THEN NULLIF(p_updates->>'reception_date', '')::timestamptz
                                ELSE reception_date END,
    estimated_completion = CASE WHEN p_updates ? 'estimated_completion'
                                THEN NULLIF(p_updates->>'estimated_completion', '')::timestamptz
                                ELSE estimated_completion END,
    completed_at         = CASE WHEN p_updates ? 'completed_at'
                                THEN NULLIF(p_updates->>'completed_at', '')::timestamptz
                                ELSE completed_at END,
    km_at_reception      = CASE WHEN p_updates ? 'km_at_reception'
                                THEN NULLIF(p_updates->>'km_at_reception', '')::int
                                ELSE km_at_reception END,
    client_request       = CASE WHEN p_updates ? 'client_request'
                                THEN p_updates->>'client_request'
                                ELSE client_request END,
    warranty_until       = CASE WHEN p_updates ? 'warranty_until'
                                THEN NULLIF(p_updates->>'warranty_until', '')::timestamptz
                                ELSE warranty_until END,
    currency             = CASE WHEN p_updates ? 'currency'
                                THEN p_updates->>'currency'
                                ELSE currency END,
    exchange_rate        = CASE WHEN p_updates ? 'exchange_rate'
                                THEN NULLIF(p_updates->>'exchange_rate', '')::numeric
                                ELSE exchange_rate END,
    branch_id            = CASE WHEN p_updates ? 'branch_id'
                                THEN NULLIF(p_updates->>'branch_id', '')::uuid
                                ELSE branch_id END
  WHERE id = p_id
  RETURNING * INTO v_order;

  IF p_items IS NOT NULL THEN
    DELETE FROM public.service_items WHERE service_order_id = p_id;
    IF jsonb_array_length(p_items) > 0 THEN
      INSERT INTO public.service_items (
        service_order_id, description, item_type,
        quantity, unit_price, total_price, sort_order
      )
      SELECT
        p_id,
        elem->>'description',
        COALESCE(elem->>'item_type', 'labor'),
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  IF p_parts IS NOT NULL THEN
    DELETE FROM public.service_parts WHERE service_order_id = p_id;
    IF jsonb_array_length(p_parts) > 0 THEN
      INSERT INTO public.service_parts (
        service_order_id, part_name, part_number,
        quantity, unit_price, total_price,
        supplier, sort_order
      )
      SELECT
        p_id,
        elem->>'part_name',
        elem->>'part_number',
        COALESCE((elem->>'quantity')::numeric, 1),
        COALESCE((elem->>'unit_price')::numeric, 0),
        COALESCE((elem->>'quantity')::numeric, 1) * COALESCE((elem->>'unit_price')::numeric, 0),
        elem->>'supplier',
        COALESCE((elem->>'sort_order')::int, (ord - 1)::int)
      FROM jsonb_array_elements(p_parts) WITH ORDINALITY AS t(elem, ord);
    END IF;
  END IF;

  SELECT * INTO v_order FROM public.service_orders WHERE id = p_id;
  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_service_order_atomic(uuid, jsonb, jsonb, jsonb)
  TO authenticated;
