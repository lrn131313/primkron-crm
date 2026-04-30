-- =============================================================================
-- CUST-S1 + CUST-S3 — search_path hardening on customer duplicate detection.
--
-- Same vector class we patched on the Messages module (MSG-SQL-1, migration
-- 20260429211800):
--
-- CUST-S1
--   `find_duplicate_customers` declared `SET search_path = public`. That
--   pins user schema visibility, but `pg_temp` is implicit-FIRST — so an
--   authenticated agent who can create temp tables (Supabase's
--   `authenticated` role can) is able to shadow `profiles` / `customers`
--   with malicious temp objects and bypass the dealership gate baked into
--   the function. Bare relation references (`customers`, `profiles`) make
--   that practical.
--
-- CUST-S3
--   `normalize_phone` had NO `SET search_path` at all. It's IMMUTABLE,
--   used in a STORED generated column (`customers.phone_normalized`),
--   and references `regexp_replace` / `trim` without schema qualifying
--   them. With pg_temp implicit-first, a temp-schema function with the
--   same name shadow-rewires phone normalization at row-write time. The
--   column lives forever with whatever value the attacker's shim
--   produced.
--
-- Fix (mirrors MSG-SQL-1):
--   * `SET search_path = public, pg_temp` — pg_temp explicit and LAST.
--   * Schema-qualify every reference: `public.profiles`, `public.customers`,
--     `public.normalize_phone`, `pg_catalog.regexp_replace`,
--     `pg_catalog.trim`, `pg_catalog.lower`. `auth.uid()` is already
--     qualified. `similarity()` and `%` operator come from `pg_trgm` which
--     verified live as living in `public` (so they're covered by
--     `search_path = public`).
--
-- Function bodies are otherwise functionally identical to the active
-- version (20260408110000) — same RPC contract, same signatures, same
-- return shape, same indexes (untouched). `phone_normalized` stored
-- column re-uses the existing values; CREATE OR REPLACE on an
-- IMMUTABLE function with the same body does NOT trigger a row
-- recompute.
-- =============================================================================

-- ── normalize_phone — used by phone_normalized generated column ─────────────
--
-- Volatility (IMMUTABLE) and signature unchanged so the dependent generated
-- column doesn't reject the replace. Body is character-equivalent — only
-- builtins are now schema-qualified, and a SET search_path is added.

CREATE OR REPLACE FUNCTION public.normalize_phone(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p IS NULL OR pg_catalog.btrim(p) = '' THEN NULL
    ELSE (
      SELECT pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(
          pg_catalog.regexp_replace(p, '[^0-9]', '', 'g'),
          '^(00)?40', ''
        ),
        '^0', ''
      )
    )
  END;
$$;

-- ── find_duplicate_customers — SECURITY DEFINER duplicate-search RPC ────────

CREATE OR REPLACE FUNCTION public.find_duplicate_customers(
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
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_phone_normalized TEXT;
  v_user_dealership_id UUID;
BEGIN
  -- SECURITY: validate caller owns the requested dealership.
  SELECT p.dealership_id
    INTO v_user_dealership_id
    FROM public.profiles p
   WHERE p.id = auth.uid();

  IF v_user_dealership_id IS DISTINCT FROM p_dealership_id THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  IF p_customer_type NOT IN ('individual', 'business') THEN
    RAISE EXCEPTION 'Invalid customer_type: %', p_customer_type;
  END IF;

  v_phone_normalized := public.normalize_phone(p_phone);

  RETURN QUERY
  WITH candidates AS (
    SELECT c.id,
           c.customer_type,
           c.first_name,
           c.last_name,
           c.company_name,
           c.email,
           c.phone,
           c.cnp::TEXT AS cnp,
           c.cui::TEXT AS cui,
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
      FROM public.customers c
     WHERE c.dealership_id = p_dealership_id
       AND c.customer_type = p_customer_type
       AND c.deleted_at IS NULL
       AND (p_exclude_id IS NULL OR c.id != p_exclude_id)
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
$$;

-- Permissions kept as in 20260408110000 (no GRANT noise needed; CREATE OR
-- REPLACE preserves the existing grants).

NOTIFY pgrst, 'reload schema';
