-- =============================================================================
-- Hotfix: customer_documents has no `deleted_at` column.
--
-- 20260513120000 and 20260513120100 reference `customer_documents.deleted_at`
-- in `delete_customer_cascade` and `get_customer_delete_impact`. The column
-- doesn't exist (verified live 2026-05-13). PostgREST returns 42703 when the
-- function is called → DeleteCustomerDialog can't fetch the impact preview.
--
-- Fix: drop the `AND deleted_at IS NULL` clause on customer_documents counts
-- in both functions. `car_documents` and `sale_documents` DO have deleted_at
-- (added later) so those stay. Function bodies otherwise unchanged.
-- =============================================================================

BEGIN;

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
    'reservations',       (SELECT COUNT(*) FROM public.car_reservations WHERE customer_id = p_customer_id),
    'activity_entries',   (SELECT COUNT(*) FROM public.activity_log WHERE customer_id = p_customer_id)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_customer_delete_impact(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_customer_delete_impact(UUID) TO authenticated;

-- delete_customer_cascade also references the column; same fix.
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

NOTIFY pgrst, 'reload schema';

COMMIT;
