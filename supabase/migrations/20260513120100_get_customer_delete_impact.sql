-- =============================================================================
-- get_customer_delete_impact — preview counts for cascade items
--
-- Companion to get_customer_delete_blockers + delete_customer_cascade
-- (20260513120000). Returns the counts of CASCADE-deleted children so the
-- DeleteCustomerDialog can render the "Vor fi șterse" preview when no
-- blockers exist.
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
    'documents',          (SELECT COUNT(*) FROM public.customer_documents WHERE customer_id = p_customer_id AND deleted_at IS NULL),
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

NOTIFY pgrst, 'reload schema';

COMMIT;
