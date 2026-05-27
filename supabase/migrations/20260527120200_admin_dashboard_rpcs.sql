BEGIN;

-- 1. admin_dashboard_stats — KPI strip + alert counts in one trip
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'totalDealerships', (SELECT count(*) FROM public.dealerships WHERE deleted_at IS NULL),
    'activeDealerships', (SELECT count(*) FROM public.dealerships WHERE deleted_at IS NULL AND is_active = true),
    'trialDealerships', (
      SELECT count(*) FROM public.subscriptions s
      JOIN public.dealerships d ON d.id = s.dealership_id
      WHERE d.deleted_at IS NULL AND s.status = 'trial'
    ),
    'totalUsers', (SELECT count(*) FROM public.profiles WHERE is_active = true),
    'totalCars', (SELECT count(*) FROM public.cars WHERE deleted_at IS NULL),
    'mrrCents', NULL,  -- placeholder until sub-project #2 (Stripe live)
    'newDealershipsThisMonth', (
      SELECT count(*) FROM public.dealerships
      WHERE deleted_at IS NULL AND created_at >= date_trunc('month', now())
    ),
    'alertCounts', jsonb_build_object(
      'emailsBounced', (
        SELECT count(*) FROM public.dealerships
        WHERE deleted_at IS NULL AND email_status = 'bounced'
      ),
      'trialExpiringSoon', (
        SELECT count(*) FROM public.subscriptions s
        JOIN public.dealerships d ON d.id = s.dealership_id
        WHERE d.deleted_at IS NULL
          AND s.status = 'trial'
          AND s.trial_ends_at IS NOT NULL
          AND s.trial_ends_at <= now() + interval '7 days'
      ),
      'pendingApproval', (
        SELECT count(*) FROM public.dealerships
        WHERE deleted_at IS NULL AND is_active = false
      ),
      'templatesPending', (
        SELECT count(*) FROM public.dealership_template_uploads
        WHERE status = 'pending' AND processed_at IS NULL
      )
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_dashboard_stats() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard_stats() TO authenticated;

-- 2. admin_search — Cmd+K universal search across 4 categories.
-- VOLATILE (not STABLE): writes to admin_search_log for PII audit trail.
CREATE OR REPLACE FUNCTION public.admin_search(p_query text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
VOLATILE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
  v_recent_count int;
  v_user uuid := auth.uid();
  v_q text := nullif(trim(p_query), '');
  v_pattern text;
BEGIN
  IF NOT (SELECT public.is_saas_admin(v_user)) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  -- Rate limit: 60 searches / 60s / user
  SELECT count(*) INTO v_recent_count
  FROM public.admin_search_log
  WHERE user_id = v_user AND created_at > now() - interval '1 minute';
  IF v_recent_count >= 60 THEN
    RAISE EXCEPTION 'rate_limit_exceeded' USING ERRCODE = '42501', HINT='admin_search 60/min';
  END IF;

  IF v_q IS NULL THEN
    RETURN jsonb_build_object(
      'dealers', '[]'::jsonb,
      'users', '[]'::jsonb,
      'pages', '[]'::jsonb,
      'auditLog', '[]'::jsonb
    );
  END IF;

  v_pattern := '%' || v_q || '%';

  SELECT jsonb_build_object(
    'dealers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name, 'cui', cui, 'email', email
      )) FROM (
        SELECT id, company_name, cui, email FROM public.dealerships
        WHERE deleted_at IS NULL
          AND (company_name ILIKE v_pattern OR cui ILIKE v_pattern OR email ILIKE v_pattern)
        ORDER BY company_name
        LIMIT 5
      ) d
    ), '[]'::jsonb),
    'users', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'full_name', p.full_name, 'email', p.email, 'dealership_id', p.dealership_id, 'dealership_name', d.company_name
      )) FROM (
        SELECT id, full_name, email, dealership_id FROM public.profiles
        WHERE is_active = true
          AND (full_name ILIKE v_pattern OR email ILIKE v_pattern OR phone ILIKE v_pattern)
        ORDER BY full_name
        LIMIT 5
      ) p
      LEFT JOIN public.dealerships d ON d.id = p.dealership_id
    ), '[]'::jsonb),
    'pages', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('label', label, 'path', path)) FROM (
        VALUES
          ('Dealeri', '/administrare/dealeri'),
          ('Funcționalități', '/administrare/functionalitati'),
          ('Jurnal Audit', '/administrare/jurnal-audit'),
          ('Documente', '/administrare/documente'),
          ('Rapoarte', '/administrare/rapoarte'),
          ('Setări', '/administrare/setari')
      ) AS pages(label, path)
      WHERE label ILIKE v_pattern OR path ILIKE v_pattern
    ), '[]'::jsonb),
    'auditLog', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id,
        'description', a.description,
        'entity_type', a.entity_type,
        'created_at', a.created_at,
        'dealership_name', d.company_name
      )) FROM (
        SELECT id, description, entity_type, created_at, dealership_id
        FROM public.activity_log
        WHERE (description ILIKE v_pattern OR entity_type ILIKE v_pattern)
        ORDER BY created_at DESC
        LIMIT 3
      ) a
      LEFT JOIN public.dealerships d ON d.id = a.dealership_id
    ), '[]'::jsonb)
  ) INTO v_result;

  -- Audit the search
  INSERT INTO public.admin_search_log (user_id, query, result_count, categories)
  VALUES (
    v_user,
    v_q,
    COALESCE(jsonb_array_length(v_result->'dealers'), 0)
    + COALESCE(jsonb_array_length(v_result->'users'), 0)
    + COALESCE(jsonb_array_length(v_result->'pages'), 0)
    + COALESCE(jsonb_array_length(v_result->'auditLog'), 0),
    jsonb_build_object(
      'dealers', COALESCE(jsonb_array_length(v_result->'dealers'), 0),
      'users', COALESCE(jsonb_array_length(v_result->'users'), 0),
      'pages', COALESCE(jsonb_array_length(v_result->'pages'), 0),
      'auditLog', COALESCE(jsonb_array_length(v_result->'auditLog'), 0)
    )
  );

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_search(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_search(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_search(text) TO authenticated;

-- 3. admin_recent_activity — feed of recent activity_log entries
CREATE OR REPLACE FUNCTION public.admin_recent_activity(p_filter text DEFAULT 'highlights', p_limit int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 100 THEN
    p_limit := 30;
  END IF;

  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) INTO v_result
  FROM (
    SELECT a.id, a.action_type, a.entity_type, a.description, a.user_name,
           a.created_at, a.dealership_id, d.company_name AS dealership_name
    FROM public.activity_log a
    LEFT JOIN public.dealerships d ON d.id = a.dealership_id
    WHERE
      CASE
        WHEN p_filter = 'highlights'
          THEN a.action_type IN ('signup', 'plan_change', 'contract_signed', 'sale_won')
        ELSE true
      END
    ORDER BY a.created_at DESC
    LIMIT p_limit
  ) t;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_recent_activity(text, int) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_recent_activity(text, int) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_recent_activity(text, int) TO authenticated;

-- 4. admin_alerts_detail — expand a single alert category to rows
CREATE OR REPLACE FUNCTION public.admin_alerts_detail(p_category text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  CASE p_category
    WHEN 'emailsBounced' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name, 'email', email,
        'email_status_at', email_status_at, 'email_status_reason', email_status_reason
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT id, company_name, email, email_status_at, email_status_reason
        FROM public.dealerships
        WHERE deleted_at IS NULL AND email_status = 'bounced'
        ORDER BY email_status_at DESC NULLS LAST
      ) d;

    WHEN 'trialExpiringSoon' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name,
        'trial_ends_at', trial_ends_at
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT d.id, d.company_name, s.trial_ends_at
        FROM public.subscriptions s
        JOIN public.dealerships d ON d.id = s.dealership_id
        WHERE d.deleted_at IS NULL
          AND s.status = 'trial'
          AND s.trial_ends_at <= now() + interval '7 days'
        ORDER BY s.trial_ends_at
      ) t;

    WHEN 'pendingApproval' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'company_name', company_name, 'cui', cui,
        'email', email, 'created_at', created_at
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT id, company_name, cui, email, created_at
        FROM public.dealerships
        WHERE deleted_at IS NULL AND is_active = false
        ORDER BY created_at
      ) p;

    WHEN 'templatesPending' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'original_filename', original_filename,
        'document_type', document_type,
        'dealership_name', dealership_name,
        'uploaded_at', uploaded_at,
        'is_modification_request', is_modification_request
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT t.id, t.original_filename, t.document_type,
               d.company_name AS dealership_name,
               t.uploaded_at, t.is_modification_request
        FROM public.dealership_template_uploads t
        LEFT JOIN public.dealerships d ON d.id = t.dealership_id
        WHERE t.status = 'pending' AND t.processed_at IS NULL
        ORDER BY t.uploaded_at DESC NULLS LAST
      ) tu;

    ELSE
      RAISE EXCEPTION 'unknown_category' USING HINT = p_category;
  END CASE;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_alerts_detail(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_alerts_detail(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_alerts_detail(text) TO authenticated;

-- 5. admin_dealer_detail — bootstrap fetch for a dealership detail page
CREATE OR REPLACE FUNCTION public.admin_dealer_detail(p_dealer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'dealership', to_jsonb(d.*),
    'owner_profile', (
      SELECT to_jsonb(p.*) FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.id
      WHERE p.dealership_id = d.id AND ur.role = 'owner'
      LIMIT 1
    ),
    'subscription', (
      SELECT jsonb_build_object(
        'status', s.status,
        'plan_code', sp.code,
        'current_period_end', s.current_period_end,
        'trial_ends_at', s.trial_ends_at
      ) FROM public.subscriptions s
      LEFT JOIN public.subscription_plans sp ON sp.id = s.plan_id
      WHERE s.dealership_id = d.id
      ORDER BY s.created_at DESC LIMIT 1
    ),
    'counts', jsonb_build_object(
      'users', (SELECT count(*) FROM public.profiles WHERE dealership_id = d.id AND is_active = true),
      'cars', (SELECT count(*) FROM public.cars WHERE dealership_id = d.id AND deleted_at IS NULL),
      'customers', (SELECT count(*) FROM public.customers WHERE dealership_id = d.id AND deleted_at IS NULL),
      'sales', (SELECT count(*) FROM public.sales WHERE dealership_id = d.id AND deleted_at IS NULL)
    ),
    'recent_activity', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'action_type', a.action_type,
        'description', a.description, 'created_at', a.created_at,
        'user_name', a.user_name
      )) FROM (
        SELECT * FROM public.activity_log
        WHERE dealership_id = d.id
        ORDER BY created_at DESC LIMIT 5
      ) a
    ), '[]'::jsonb)
  ) INTO v_result
  FROM public.dealerships d
  WHERE d.id = p_dealer_id AND d.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'dealership_not_found' USING HINT = p_dealer_id::text;
  END IF;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_dealer_detail(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_dealer_detail(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_dealer_detail(uuid) TO authenticated;

COMMIT;
