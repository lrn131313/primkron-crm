-- Duplicate Customer Detection
-- normalize_phone function + phone_normalized column + find_duplicate_customers RPC

-- 1. Phone normalization function (IMMUTABLE for expression index)
CREATE OR REPLACE FUNCTION normalize_phone(p text) RETURNS text AS $$
  SELECT CASE
    WHEN p IS NULL OR trim(p) = '' THEN NULL
    ELSE (
      SELECT regexp_replace(
        regexp_replace(
          regexp_replace(p, '[^0-9]', '', 'g'),
          '^(00)?40', ''
        ),
        '^0', ''
      )
    )
  END;
$$ LANGUAGE sql IMMUTABLE;

-- 2. Stored generated column for indexed phone lookups
ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone_normalized TEXT
  GENERATED ALWAYS AS (normalize_phone(phone)) STORED;

-- 3. Indexes
CREATE INDEX IF NOT EXISTS idx_customers_phone_normalized
  ON customers (dealership_id, phone_normalized)
  WHERE phone_normalized IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_customers_representative_cnp
  ON customers (dealership_id, representative_cnp)
  WHERE representative_cnp IS NOT NULL AND representative_cnp != '' AND deleted_at IS NULL;

-- 4. RPC: find_duplicate_customers
CREATE OR REPLACE FUNCTION find_duplicate_customers(
  p_dealership_id UUID,
  p_customer_type TEXT,
  p_first_name TEXT DEFAULT NULL,
  p_last_name TEXT DEFAULT NULL,
  p_company_name TEXT DEFAULT NULL,
  p_email TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL,
  p_cnp TEXT DEFAULT NULL,
  p_cui TEXT DEFAULT NULL,
  p_representative_cnp TEXT DEFAULT NULL,
  p_exclude_id UUID DEFAULT NULL
) RETURNS TABLE (
  id UUID,
  customer_type TEXT,
  first_name TEXT,
  last_name TEXT,
  company_name TEXT,
  email TEXT,
  phone TEXT,
  cnp TEXT,
  cui TEXT,
  match_reasons TEXT[],
  match_score double precision
) AS $$
DECLARE
  v_phone_normalized TEXT;
  v_user_dealership_id UUID;
BEGIN
  -- SECURITY: Validate caller owns the dealership
  SELECT p.dealership_id INTO v_user_dealership_id
  FROM profiles p WHERE p.id = auth.uid();

  IF v_user_dealership_id IS DISTINCT FROM p_dealership_id THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  -- Validate customer_type
  IF p_customer_type NOT IN ('individual', 'business') THEN
    RAISE EXCEPTION 'Invalid customer_type: %', p_customer_type;
  END IF;

  v_phone_normalized := normalize_phone(p_phone);

  RETURN QUERY
  WITH candidates AS (
    SELECT c.id, c.customer_type, c.first_name, c.last_name, c.company_name,
           c.email, c.phone, c.cnp::TEXT AS cnp, c.cui::TEXT AS cui,
           -- Exact matches (with explicit NULL checks)
           (p_cnp IS NOT NULL AND p_cnp != '' AND c.cnp IS NOT NULL
            AND lower(trim(c.cnp)) = lower(trim(p_cnp))) AS cnp_match,
           (p_cui IS NOT NULL AND p_cui != '' AND c.cui IS NOT NULL
            AND lower(trim(c.cui)) = lower(trim(p_cui))) AS cui_match,
           (p_email IS NOT NULL AND p_email != '' AND c.email IS NOT NULL
            AND lower(trim(c.email)) = lower(trim(p_email))) AS email_match,
           (v_phone_normalized IS NOT NULL AND v_phone_normalized != ''
            AND c.phone_normalized IS NOT NULL
            AND c.phone_normalized = v_phone_normalized) AS phone_match,
           (p_representative_cnp IS NOT NULL AND p_representative_cnp != ''
            AND c.representative_cnp IS NOT NULL
            AND lower(trim(c.representative_cnp)) = lower(trim(p_representative_cnp))) AS rep_cnp_match,
           -- Fuzzy matches (gated by customer_type)
           (CASE WHEN p_customer_type = 'individual'
                 AND p_first_name IS NOT NULL AND p_last_name IS NOT NULL
                 AND c.first_name IS NOT NULL AND c.last_name IS NOT NULL
                 THEN (similarity(lower(c.first_name), lower(p_first_name))
                       + similarity(lower(c.last_name), lower(p_last_name))) / 2.0
                 ELSE 0 END) AS name_sim,
           (CASE WHEN p_customer_type = 'business'
                 AND p_company_name IS NOT NULL AND c.company_name IS NOT NULL
                 THEN similarity(lower(c.company_name), lower(p_company_name))
                 ELSE 0 END) AS company_sim
    FROM customers c
    WHERE c.dealership_id = p_dealership_id
      AND c.customer_type = p_customer_type
      AND c.deleted_at IS NULL
      AND (p_exclude_id IS NULL OR c.id != p_exclude_id)
      -- Pre-filter: at least one criterion must match
      AND (
        (p_cnp IS NOT NULL AND p_cnp != '' AND c.cnp IS NOT NULL
         AND lower(trim(c.cnp)) = lower(trim(p_cnp)))
        OR (p_cui IS NOT NULL AND p_cui != '' AND c.cui IS NOT NULL
            AND lower(trim(c.cui)) = lower(trim(p_cui)))
        OR (p_email IS NOT NULL AND p_email != '' AND c.email IS NOT NULL
            AND lower(trim(c.email)) = lower(trim(p_email)))
        OR (v_phone_normalized IS NOT NULL AND v_phone_normalized != ''
            AND c.phone_normalized IS NOT NULL
            AND c.phone_normalized = v_phone_normalized)
        OR (p_representative_cnp IS NOT NULL AND p_representative_cnp != ''
            AND c.representative_cnp IS NOT NULL
            AND lower(trim(c.representative_cnp)) = lower(trim(p_representative_cnp)))
        OR (p_customer_type = 'individual'
            AND p_first_name IS NOT NULL AND p_last_name IS NOT NULL
            AND c.first_name IS NOT NULL AND c.last_name IS NOT NULL
            AND c.first_name % p_first_name AND c.last_name % p_last_name)
        OR (p_customer_type = 'business'
            AND p_company_name IS NOT NULL AND c.company_name IS NOT NULL
            AND c.company_name % p_company_name)
      )
  )
  SELECT
    cd.id, cd.customer_type, cd.first_name, cd.last_name, cd.company_name,
    cd.email, cd.phone, cd.cnp, cd.cui,
    ARRAY_REMOVE(ARRAY[
      CASE WHEN cd.cnp_match THEN 'cnp' END,
      CASE WHEN cd.cui_match THEN 'cui' END,
      CASE WHEN cd.email_match THEN 'email' END,
      CASE WHEN cd.phone_match THEN 'phone' END,
      CASE WHEN cd.rep_cnp_match THEN 'representative_cnp' END,
      CASE WHEN cd.name_sim >= 0.4 THEN 'name_similar' END,
      CASE WHEN cd.company_sim >= 0.5 THEN 'company_similar' END
    ], NULL)::TEXT[] AS match_reasons,
    (
      (CASE WHEN cd.cnp_match THEN 1.0 ELSE 0 END) +
      (CASE WHEN cd.cui_match THEN 1.0 ELSE 0 END) +
      (CASE WHEN cd.email_match THEN 0.7 ELSE 0 END) +
      (CASE WHEN cd.phone_match THEN 0.7 ELSE 0 END) +
      (CASE WHEN cd.rep_cnp_match THEN 0.8 ELSE 0 END) +
      (CASE WHEN cd.name_sim >= 0.4 THEN cd.name_sim * 0.3 ELSE 0 END) +
      (CASE WHEN cd.company_sim >= 0.5 THEN cd.company_sim * 0.3 ELSE 0 END)
    ) AS match_score
  FROM candidates cd
  WHERE cd.cnp_match OR cd.cui_match OR cd.email_match OR cd.phone_match OR cd.rep_cnp_match
     OR (cd.name_sim >= 0.4 AND (cd.email_match OR cd.phone_match))
     OR (cd.company_sim >= 0.5 AND (cd.cui_match OR cd.email_match OR cd.phone_match))
  ORDER BY match_score DESC
  LIMIT 5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 5. Permissions
REVOKE ALL ON FUNCTION find_duplicate_customers(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION find_duplicate_customers(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) TO authenticated;
