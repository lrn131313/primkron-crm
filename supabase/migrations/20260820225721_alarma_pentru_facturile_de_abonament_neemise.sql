-- Eşecul de facturare urcă în „Atenţie · acum"
-- ------------------------------------------------------------------
-- Masa `esecuri_facturare_abonament` există de acum câteva minute, dar o masă
-- pe care n-o citeşte niciun ecran e tot o tăcere. Aici se leagă de coloana de
-- alarme din tabloul de bord al administrării, lângă „emailuri respinse" şi
-- „dealeri în aşteptare".
--
-- Se numără DOAR alarmele nerezolvate. Cele care s-au stins singure (factura a
-- ieşit până la urmă) rămân în masă ca urmă, dar nu mai sună.

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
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
    'totalUsers', (
      SELECT count(*)
      FROM public.profiles p
      JOIN public.dealerships d ON d.id = p.dealership_id
      WHERE p.is_active = true AND d.deleted_at IS NULL
    ),
    'totalCars', (SELECT count(*) FROM public.cars WHERE deleted_at IS NULL),
    'mrrCents', NULL,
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
      ),
      -- Bani încasaţi fără factură dată. Cea mai scumpă tăcere din produs.
      'invoicesFailed', (
        SELECT count(*) FROM public.esecuri_facturare_abonament
        WHERE rezolvat_la IS NULL
      ),
      'supportNewTickets', (
        SELECT count(*) FROM public.support_tickets
        WHERE status = 'new'
      )
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

create or replace function public.admin_alerts_detail(p_category text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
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

    WHEN 'invoicesFailed' THEN
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', id, 'dealership_id', dealership_id,
        'company_name', company_name,
        'stripe_invoice_id', stripe_invoice_id,
        'motiv', motiv, 'cod', cod,
        'incercari', incercari, 'incercat_la', incercat_la
      )), '[]'::jsonb) INTO v_result
      FROM (
        SELECT e.id, e.dealership_id, d.company_name, e.stripe_invoice_id,
               e.motiv, e.cod, e.incercari, e.incercat_la
        FROM public.esecuri_facturare_abonament e
        LEFT JOIN public.dealerships d ON d.id = e.dealership_id
        WHERE e.rezolvat_la IS NULL
        ORDER BY e.incercat_la DESC
      ) ef;

    ELSE
      RAISE EXCEPTION 'unknown_category' USING HINT = p_category;
  END CASE;

  RETURN v_result;
END;
$function$;
