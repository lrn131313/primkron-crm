-- ============================================================================
-- Service module: drop customer link entirely (Slice 1 of service audit)
--
-- Product decision 2026-05-13: the Service module is an internal tracking
-- tool used only by agents/owners to record which cars are in service, what
-- needs to be paid, etc. The customer who happens to own the car has no
-- business relationship with the service order itself. Remove the FK + the
-- propagation paths so customer detail pages no longer accumulate service
-- activity, and the form/UI stops asking for an irrelevant field.
--
-- See: project_service_audit_2026_05_13.md (covers SVC-Q6, SVC-U6 partial,
-- and the new product decision).
-- ============================================================================

-- 1) Drop the FK constraint. Named by Postgres' default convention.
ALTER TABLE public.service_orders
  DROP CONSTRAINT IF EXISTS service_orders_customer_id_fkey;

-- 2) Drop the supporting index.
DROP INDEX IF EXISTS public.idx_service_orders_customer;

-- 3) Drop the column.
ALTER TABLE public.service_orders
  DROP COLUMN IF EXISTS customer_id;

-- ============================================================================
-- Replace the atomic RPCs without customer_id in the INSERT / allow-list.
-- Body otherwise identical to migration 20260415230000.
-- ============================================================================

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
  v_authorized boolean;
BEGIN
  IF p_dealership_id IS NULL OR p_created_by IS NULL THEN
    RAISE EXCEPTION 'dealership_id and created_by are required';
  END IF;

  -- Caller must belong to the target dealership.
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) INTO v_authorized;
  IF NOT v_authorized THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership';
  END IF;

  INSERT INTO public.service_orders (
    dealership_id, created_by, branch_id,
    car_id, mechanic_id, mechanic_text,
    title,
    status, priority,
    reception_date, estimated_completion, completed_at,
    km_at_reception,
    client_request, internal_notes,
    warranty_until,
    currency, exchange_rate,
    order_number
  )
  VALUES (
    p_dealership_id,
    p_created_by,
    NULLIF(p_order->>'branch_id', '')::uuid,
    NULLIF(p_order->>'car_id', '')::uuid,
    NULLIF(p_order->>'mechanic_id', '')::uuid,
    p_order->>'mechanic_text',
    p_order->>'title',
    COALESCE(p_order->>'status', 'scheduled'),
    COALESCE(p_order->>'priority', 'normal'),
    COALESCE(NULLIF(p_order->>'reception_date', '')::timestamptz, now()),
    NULLIF(p_order->>'estimated_completion', '')::timestamptz,
    NULLIF(p_order->>'completed_at', '')::timestamptz,
    NULLIF(p_order->>'km_at_reception', '')::int,
    p_order->>'client_request',
    p_order->>'internal_notes',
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
  v_authorized boolean;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'order id is required';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.profiles pr
    JOIN public.service_orders so ON so.dealership_id = pr.dealership_id
    WHERE pr.id = auth.uid() AND so.id = p_id
  ) INTO v_authorized;
  IF NOT v_authorized THEN
    RAISE EXCEPTION 'Unauthorized or order not found';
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
    status               = CASE WHEN p_updates ? 'status'
                                THEN p_updates->>'status'
                                ELSE status END,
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
    internal_notes       = CASE WHEN p_updates ? 'internal_notes'
                                THEN p_updates->>'internal_notes'
                                ELSE internal_notes END,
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
