-- ============================================================
-- Migration: Refactor customer statuses (decouple from pipeline)
-- Customer statuses: nou, activ, client, inactiv, de_recontactat, refuzat
-- Pipeline stages remain unchanged: nou, contactat, interesat, oferta_trimisa, negociere, castigat, pierdut
-- ============================================================

-- 1. Drop old CHECK constraint
ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_lead_status_check;

-- 2. Migrate existing data to new statuses (single pass + fallback)
UPDATE public.customers
SET lead_status = CASE
  WHEN lead_status IN ('prospect', 'nou') THEN 'nou'
  WHEN lead_status IN ('contacted', 'contactat', 'qualified', 'interesat',
                        'proposal', 'oferta_trimisa', 'negotiation', 'negociere') THEN 'activ'
  WHEN lead_status IN ('closed_won', 'castigat') THEN 'client'
  WHEN lead_status IN ('closed_lost', 'pierdut') THEN 'refuzat'
  ELSE 'nou'
END
WHERE lead_status NOT IN ('nou', 'activ', 'client', 'inactiv', 'de_recontactat', 'refuzat');

-- 3. Add new CHECK constraint with the new values
ALTER TABLE public.customers ADD CONSTRAINT customers_lead_status_check
  CHECK (lead_status IN ('nou', 'activ', 'client', 'inactiv', 'de_recontactat', 'refuzat'));

-- 4. Set default to 'nou'
ALTER TABLE public.customers ALTER COLUMN lead_status SET DEFAULT 'nou';

-- 5. Fix get_dealership_stats RPC — drop + recreate (return type changed)
DROP FUNCTION IF EXISTS public.get_dealership_stats(uuid);
CREATE OR REPLACE FUNCTION public.get_dealership_stats(p_dealership_id uuid)
RETURNS TABLE(
  total_customers bigint,
  active_customers bigint,
  total_cars bigint,
  available_cars bigint,
  active_deals bigint,
  total_revenue numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT count(*) FROM public.customers
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL
    ) AS total_customers,

    (SELECT count(*) FROM public.customers
      WHERE dealership_id = p_dealership_id
        AND deleted_at IS NULL
        AND lead_status NOT IN ('inactiv', 'refuzat')
    ) AS active_customers,

    (SELECT count(*) FROM public.cars
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL
    ) AS total_cars,

    (SELECT count(*) FROM public.cars
      WHERE dealership_id = p_dealership_id AND deleted_at IS NULL AND status = 'available'
    ) AS available_cars,

    (SELECT count(*) FROM public.sales_pipeline
      WHERE dealership_id = p_dealership_id
        AND stage NOT IN ('castigat', 'pierdut')
    ) AS active_deals,

    (SELECT COALESCE(sum(sale_price), 0) FROM public.contracts
      WHERE dealership_id = p_dealership_id AND status = 'signed'
    ) AS total_revenue;
END;
$$;
