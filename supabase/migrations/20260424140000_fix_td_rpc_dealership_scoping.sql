-- =============================================================================
-- Fix SECURITY DEFINER RPCs: check_td_overlap + get_active_td_for_car were
-- scoped by car_id only, allowing cross-tenant probing (any authenticated
-- user could check any car's overlap / active TD + leak customer names).
--
-- Fix: restrict to the caller's dealership by looking up profiles.dealership_id
-- from auth.uid() and filtering rows. Keep SECURITY DEFINER (needed so the
-- function runs after profile lookup) but add WHERE dealership_id = ...
-- clauses and deny access when profile row is missing.
-- =============================================================================

-- 1. check_td_overlap — add dealership filter
CREATE OR REPLACE FUNCTION public.check_td_overlap(
  p_car_id uuid,
  p_date timestamptz,
  p_duration_minutes int,
  p_exclude_td_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id uuid;
BEGIN
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
    WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.test_drives
    WHERE car_id = p_car_id
      AND dealership_id = v_dealership_id
      AND status NOT IN ('cancelled', 'no_show')
      AND test_drive_date IS NOT NULL
      AND test_drive_duration IS NOT NULL
      AND (p_exclude_td_id IS NULL OR id != p_exclude_td_id)
      AND test_drive_date < (p_date + (p_duration_minutes || ' minutes')::interval)
      AND (test_drive_date + (test_drive_duration || ' minutes')::interval) > p_date
  );
END;
$$;

-- 2. get_active_td_for_car — add dealership filter
CREATE OR REPLACE FUNCTION public.get_active_td_for_car(p_car_id uuid)
RETURNS TABLE (
  td_id uuid,
  td_status text,
  customer_id uuid,
  customer_first_name text,
  customer_last_name text,
  customer_company_name text,
  customer_type text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dealership_id uuid;
BEGIN
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles
    WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  RETURN QUERY
    SELECT
      td.id AS td_id,
      td.status AS td_status,
      c.id AS customer_id,
      c.first_name AS customer_first_name,
      c.last_name AS customer_last_name,
      c.company_name AS customer_company_name,
      c.customer_type
    FROM public.test_drives td
    JOIN public.customers c ON c.id = td.customer_id
    WHERE td.car_id = p_car_id
      AND td.dealership_id = v_dealership_id
      AND td.status IN ('scheduled', 'in_progress')
    ORDER BY td.created_at DESC
    LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_td_overlap(uuid, timestamptz, int, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_td_for_car(uuid) TO authenticated;
