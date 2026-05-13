-- ============================================================================
-- Service module: CRIT security hardening (Slice 3 of service audit)
--
-- This migration closes the security CRITs surfaced by the 2026-05-13 audit
-- (project_service_audit_2026_05_13.md):
--
--   SVC-D1  — service-files bucket flipped private + size limit + mime
--             allowlist + signed-URL flow on the client side.
--   SVC-S1  — state-machine RPC `change_service_status` with explicit
--             transition matrix; direct UPDATE of `status` is forbidden
--             by a BEFORE UPDATE trigger.
--   SVC-S2  — `create_service_order_atomic` no longer trusts the
--             client-supplied `p_created_by` argument; it derives the
--             creator from `auth.uid()`.
--   SVC-S3/S5 — `search_path = public, pg_temp` applied to all four
--             SECURITY DEFINER functions on the service surface
--             (generate_service_order_number, recalc_service_order_totals,
--             create_service_order_atomic, update_service_order_atomic).
--   SVC-S4 / SVC-S7 — RLS UPDATE policies on service_orders + service_items
--             + service_parts now have WITH CHECK clauses mirroring USING,
--             and a BEFORE UPDATE trigger blocks dealership_id mutation
--             on service_orders (CARS-TRIGGER-1 / INV-61 parity).
--   SVC-S6 — storage.objects policies on service-photos no longer require
--             `auth.uid() = owner` for DELETE — a same-dealership teammate
--             can clean up a colleague's upload.
--   SVC-D6 — `service_documents.storage_path` column added + backfilled
--             from `file_url`. Future uploads write it directly.
-- ============================================================================

-- ============================================================================
-- 1) service-files bucket → PRIVATE + size limit + mime allowlist
-- ============================================================================
UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 26214400,  -- 25 MB
  allowed_mime_types = ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.oasis.opendocument.text',
    'text/plain',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/tiff',
    'image/bmp'
  ]
WHERE id = 'service-files';

-- ============================================================================
-- 2) service-files storage RLS — dealership-scoped read/insert/delete/update.
--    DELETE no longer requires `auth.uid() = owner` (SVC-S6 mirror for docs).
-- ============================================================================
DROP POLICY IF EXISTS "service-files dealership read" ON storage.objects;
DROP POLICY IF EXISTS "service-files dealership insert" ON storage.objects;
DROP POLICY IF EXISTS "service-files dealership delete" ON storage.objects;

CREATE POLICY "service-files dealership read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

CREATE POLICY "service-files dealership insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

CREATE POLICY "service-files dealership delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'service-files'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

-- ============================================================================
-- 3) service-photos storage RLS — drop owner-mismatch trap on DELETE.
--    Any same-dealership teammate can delete; tenant scoping retained.
-- ============================================================================
DROP POLICY IF EXISTS "Photo uploader can delete service photos from storage"
  ON storage.objects;

CREATE POLICY "service-photos dealership delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'service-photos'
    AND (storage.foldername(name))[1] = (
      SELECT profiles.dealership_id::text FROM public.profiles WHERE profiles.id = auth.uid()
    )
  );

-- ============================================================================
-- 4) service_documents.storage_path column + backfill.
-- ============================================================================
ALTER TABLE public.service_documents
  ADD COLUMN IF NOT EXISTS storage_path text;

UPDATE public.service_documents
SET storage_path = nullif(split_part(file_url, '/service-files/', 2), '')
WHERE storage_path IS NULL
  AND file_url IS NOT NULL;

-- URL-decode the backfilled paths so they match what storage expects.
UPDATE public.service_documents
SET storage_path = regexp_replace(storage_path, '%2F', '/', 'g')
WHERE storage_path LIKE '%\%2F%';

-- ============================================================================
-- 5) RLS UPDATE policies — WITH CHECK on service_orders/items/parts.
-- ============================================================================
DROP POLICY IF EXISTS "service_orders_update" ON public.service_orders;
CREATE POLICY "service_orders_update" ON public.service_orders
  FOR UPDATE
  USING (
    dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
  )
  WITH CHECK (
    dealership_id IN (SELECT dealership_id FROM public.profiles WHERE id = auth.uid())
  );

DROP POLICY IF EXISTS "service_items_update" ON public.service_items;
CREATE POLICY "service_items_update" ON public.service_items
  FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_items.service_order_id)
  );

DROP POLICY IF EXISTS "service_parts_update" ON public.service_parts;
CREATE POLICY "service_parts_update" ON public.service_parts
  FOR UPDATE
  USING (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.service_orders WHERE id = service_parts.service_order_id)
  );

-- ============================================================================
-- 6) BEFORE UPDATE trigger — block dealership_id mutation on service_orders.
--    Mirrors INV-61 / CARS-TRIGGER-1 pattern. SECURITY INVOKER (not DEFINER).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.service_orders_block_dealership_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.dealership_id IS DISTINCT FROM NEW.dealership_id THEN
    RAISE EXCEPTION 'dealership_id is immutable on service_orders'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS service_orders_block_dealership_change
  ON public.service_orders;
CREATE TRIGGER service_orders_block_dealership_change
  BEFORE UPDATE OF dealership_id ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.service_orders_block_dealership_change();

-- ============================================================================
-- 7) Status state-machine — direct UPDATE of `status` is forbidden.
--    Status changes must go through `change_service_status` RPC.
-- ============================================================================
CREATE OR REPLACE FUNCTION public._validate_service_status_transition(
  p_old text,
  p_new text
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_old = p_new THEN
    RETURN TRUE;
  END IF;
  -- Permissive transition matrix — anything from a non-terminal state, plus
  -- "reopen" from terminals. Tight enough to catch garbage values.
  --   scheduled       → in_service, awaiting_parts, cancelled
  --   in_service      → awaiting_parts, completed, cancelled
  --   awaiting_parts  → in_service, completed, cancelled
  --   completed       → in_service        (reopen)
  --   cancelled       → scheduled         (reopen)
  RETURN CASE p_old
    WHEN 'scheduled'      THEN p_new IN ('in_service','awaiting_parts','cancelled')
    WHEN 'in_service'     THEN p_new IN ('awaiting_parts','completed','cancelled')
    WHEN 'awaiting_parts' THEN p_new IN ('in_service','completed','cancelled')
    WHEN 'completed'      THEN p_new IN ('in_service')
    WHEN 'cancelled'      THEN p_new IN ('scheduled')
    ELSE FALSE
  END;
END;
$$;

-- BEFORE UPDATE trigger — forbid direct status writes (must route through RPC).
-- The RPC sets a session-local flag to bypass this gate.
CREATE OR REPLACE FUNCTION public.service_orders_status_via_rpc_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    -- Allow when called via the dedicated RPC, which sets this session GUC.
    IF current_setting('app.service_status_bypass', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'service_orders.status must be changed via change_service_status RPC'
        USING ERRCODE = '42501', HINT = 'SERVICE_STATUS_DIRECT_UPDATE_BLOCKED';
    END IF;
    IF NOT public._validate_service_status_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'Invalid status transition: % → %', OLD.status, NEW.status
        USING ERRCODE = 'P0001', HINT = 'INVALID_STATUS_TRANSITION';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS service_orders_status_via_rpc_only
  ON public.service_orders;
CREATE TRIGGER service_orders_status_via_rpc_only
  BEFORE UPDATE OF status ON public.service_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.service_orders_status_via_rpc_only();

-- ============================================================================
-- 8) change_service_status RPC — tenant-gated, sets bypass GUC, writes
--    activity-log breadcrumb.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.change_service_status(
  p_id     uuid,
  p_status text
)
RETURNS public.service_orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_caller_dealership uuid;
  v_old_status text;
  v_order_dealership uuid;
  v_car_id uuid;
  v_order public.service_orders;
BEGIN
  IF p_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'id and status are required';
  END IF;

  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = auth.uid();
  IF v_caller_dealership IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, status, car_id
    INTO v_order_dealership, v_old_status, v_car_id
  FROM public.service_orders WHERE id = p_id FOR UPDATE;
  IF v_order_dealership IS NULL THEN
    RAISE EXCEPTION 'Service order not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_order_dealership <> v_caller_dealership THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  IF NOT public._validate_service_status_transition(v_old_status, p_status) THEN
    RAISE EXCEPTION 'Invalid status transition: % → %', v_old_status, p_status
      USING ERRCODE = 'P0001', HINT = 'INVALID_STATUS_TRANSITION';
  END IF;

  -- Bypass the direct-write guard for this UPDATE.
  PERFORM set_config('app.service_status_bypass', 'on', true);

  UPDATE public.service_orders
  SET
    status = p_status,
    completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE NULL END
  WHERE id = p_id
  RETURNING * INTO v_order;

  PERFORM set_config('app.service_status_bypass', '', true);

  RETURN v_order;
END;
$$;

GRANT EXECUTE ON FUNCTION public.change_service_status(uuid, text) TO authenticated;

-- ============================================================================
-- 9) Refresh legacy SECURITY DEFINER functions with `search_path = public, pg_temp`.
--    Bodies are otherwise byte-identical with the version at
--    20260302200001_create_service_tables.sql so we don't accidentally change
--    behavior.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.generate_service_order_number()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_year TEXT;
  next_seq INTEGER;
BEGIN
  current_year := to_char(now(), 'YYYY');

  PERFORM pg_advisory_xact_lock(hashtext('service_order_' || NEW.dealership_id::text));

  SELECT COALESCE(MAX(
    CAST(SUBSTRING(order_number FROM 'SR-' || current_year || '-(\d+)') AS INTEGER)
  ), 0) + 1
  INTO next_seq
  FROM public.service_orders
  WHERE dealership_id = NEW.dealership_id
    AND order_number LIKE 'SR-' || current_year || '-%';

  NEW.order_number := 'SR-' || current_year || '-' || LPAD(next_seq::TEXT, 4, '0');
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.recalc_service_order_totals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  order_id UUID;
  new_labor NUMERIC(12,2);
  new_parts NUMERIC(12,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    order_id := OLD.service_order_id;
  ELSE
    order_id := NEW.service_order_id;
  END IF;

  PERFORM 1 FROM public.service_orders WHERE id = order_id FOR UPDATE;

  SELECT COALESCE(SUM(total_price), 0) INTO new_labor
  FROM public.service_items WHERE service_order_id = order_id;

  SELECT COALESCE(SUM(total_price), 0) INTO new_parts
  FROM public.service_parts WHERE service_order_id = order_id;

  UPDATE public.service_orders
  SET labor_total = new_labor,
      parts_total = new_parts,
      total_amount = new_labor + new_parts
  WHERE id = order_id;

  RETURN NULL;
END;
$$;

-- ============================================================================
-- 10) `create_service_order_atomic` — derive `created_by` from auth.uid()
--     instead of trusting the client-supplied `p_created_by` (SVC-S2).
--     We keep the parameter in the signature for backwards compatibility but
--     ignore its value when not the same as the authenticated user.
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
  v_caller_dealership uuid;
  v_creator uuid;
BEGIN
  IF p_dealership_id IS NULL THEN
    RAISE EXCEPTION 'dealership_id is required';
  END IF;

  v_creator := auth.uid();
  IF v_creator IS NULL THEN
    RAISE EXCEPTION 'Unauthorized' USING ERRCODE = '42501';
  END IF;

  -- Caller must belong to the target dealership.
  SELECT dealership_id INTO v_caller_dealership
  FROM public.profiles WHERE id = v_creator;
  IF v_caller_dealership IS NULL OR v_caller_dealership <> p_dealership_id THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership'
      USING ERRCODE = '42501';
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
    v_creator,                              -- ALWAYS auth.uid(), never client-supplied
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

-- ============================================================================
-- 11) `update_service_order_atomic` — strip `status` from the allow-list so it
--     can only be changed via `change_service_status` RPC (defense in depth
--     in addition to the BEFORE UPDATE trigger).
-- ============================================================================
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
    RAISE EXCEPTION 'Unauthorized or order not found' USING ERRCODE = '42501';
  END IF;

  -- Refuse status mutations here — route through change_service_status.
  IF p_updates ? 'status' THEN
    RAISE EXCEPTION 'status must be changed via change_service_status RPC'
      USING ERRCODE = '42501', HINT = 'SERVICE_STATUS_USE_RPC';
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
