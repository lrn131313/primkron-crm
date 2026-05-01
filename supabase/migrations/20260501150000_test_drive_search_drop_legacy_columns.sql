-- Test Drive — fix search_test_drives RPC after Slice 3 column drop
--
-- Slice 3 (`20260501130000_test_drive_logic_fixes.sql`) dropped
-- test_drives.notes + test_drives.customer_feedback (data migrated to
-- test_drive_notes table), but `search_test_drives` was overlooked and
-- still references `td.notes` / `td.customer_feedback`. Result: index
-- page query 400s with `column td.notes does not exist`.
--
-- Drop the function and recreate without those two output columns. The
-- client (TestDriveWithRelations) already removed them from the type +
-- mappers in Slice 3, so they were dead in the response anyway.

BEGIN;

DROP FUNCTION IF EXISTS public.search_test_drives(uuid, text, text[], uuid[], text, date, date, uuid, integer, integer);

CREATE FUNCTION public.search_test_drives(
  p_dealership_id uuid,
  p_search text DEFAULT NULL,
  p_statuses text[] DEFAULT NULL,
  p_agent_ids uuid[] DEFAULT NULL,
  p_accord text DEFAULT 'all',
  p_date_from date DEFAULT NULL,
  p_date_to date DEFAULT NULL,
  p_customer_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 500,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  contract_number text,
  created_at timestamp with time zone,
  updated_at timestamp with time zone,
  test_drive_date timestamp with time zone,
  test_drive_route text,
  test_drive_duration integer,
  test_drive_km_start numeric,
  test_drive_km_end numeric,
  test_drive_interested boolean,
  assigned_agent_id uuid,
  status text,
  test_drive_checklist jsonb,
  contract_id uuid,
  created_by uuid,
  customer_id uuid,
  car_id uuid,
  customer_first_name text,
  customer_last_name text,
  customer_company_name text,
  customer_type text,
  customer_phone text,
  customer_email text,
  car_make text,
  car_model text,
  car_year integer,
  car_stock_number text,
  agent_first_name text,
  agent_last_name text,
  agent_full_name text,
  total_count bigint
)
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $function$
  WITH filtered AS (
    SELECT
      td.id,
      ''::TEXT AS contract_number,
      td.created_at,
      td.updated_at,
      td.test_drive_date,
      td.test_drive_route,
      td.test_drive_duration,
      td.test_drive_km_start::NUMERIC,
      td.test_drive_km_end::NUMERIC,
      td.test_drive_interested,
      td.assigned_agent_id,
      td.status,
      td.test_drive_checklist,
      td.contract_id,
      td.created_by,
      td.customer_id,
      td.car_id,
      cust.first_name  AS customer_first_name,
      cust.last_name   AS customer_last_name,
      cust.company_name AS customer_company_name,
      cust.customer_type AS customer_type,
      cust.phone        AS customer_phone,
      cust.email        AS customer_email,
      car.make          AS car_make,
      car.model         AS car_model,
      car.year          AS car_year,
      car.stock_number  AS car_stock_number,
      p.first_name      AS agent_first_name,
      p.last_name       AS agent_last_name,
      p.full_name       AS agent_full_name
    FROM public.test_drives td
    LEFT JOIN public.customers cust ON td.customer_id = cust.id
    LEFT JOIN public.cars car ON td.car_id = car.id
    LEFT JOIN public.profiles p ON td.assigned_agent_id = p.id
    WHERE td.dealership_id = p_dealership_id
      AND (p_customer_id IS NULL OR td.customer_id = p_customer_id)
      AND (p_statuses IS NULL OR td.status = ANY(p_statuses) OR (
        'scheduled' = ANY(p_statuses) AND td.status = 'scheduled'
      ))
      AND (p_agent_ids IS NULL OR td.assigned_agent_id = ANY(p_agent_ids))
      AND (
        p_accord IS NULL OR p_accord = 'all'
        OR (p_accord = 'signed' AND td.status = 'completed')
        OR (p_accord = 'unsigned' AND td.status IS DISTINCT FROM 'completed')
      )
      AND (p_date_from IS NULL OR td.test_drive_date >= p_date_from::TIMESTAMPTZ)
      AND (p_date_to IS NULL OR td.test_drive_date < (p_date_to + INTERVAL '1 day')::TIMESTAMPTZ)
      AND (
        p_search IS NULL OR p_search = '' OR
        public.unaccent(COALESCE(cust.first_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.last_name, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(cust.company_name, '')) ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.make, ''))  ILIKE '%' || public.unaccent(p_search) || '%' OR
        public.unaccent(COALESCE(car.model, '')) ILIKE '%' || public.unaccent(p_search) || '%'
      )
  )
  SELECT
    f.*,
    COUNT(*) OVER()::BIGINT AS total_count
  FROM filtered f
  ORDER BY f.updated_at DESC NULLS LAST, f.id DESC
  LIMIT LEAST(GREATEST(p_limit, 1), 500)
  OFFSET GREATEST(p_offset, 0);
$function$;

GRANT EXECUTE ON FUNCTION public.search_test_drives(uuid, text, text[], uuid[], text, date, date, uuid, integer, integer) TO authenticated;

COMMIT;
