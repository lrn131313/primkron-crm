-- Programul de recomandare pleacă de tot, cu mese cu tot.
--
-- Owner, 13 aug 2026: „scoatem sistemul de referral complet, îl ştergem."
--
-- Pe 13 aug a ieşit din interfaţă, dar mesele au rămas dinadins — proiectul e
-- pe Supabase Free, adică ZERO copii de siguranţă, şi o masă ştearsă nu se mai
-- întoarce. Ownerul a cerut apoi explicit ştergerea, deci se duc şi ele.
--
-- Ce se pierde, ca să fie scris: 2 rânduri în `referral_codes` (coduri
-- generate, nefolosite de nimeni) şi 0 rânduri în `referrals`. Niciun dealer
-- n-a fost adus prin program, deci nimeni nu rămâne dator nimănui.
--
-- ⚠️ NU se atinge `sales.referred_by_customer_id` — aia e „ce client mi l-a
-- recomandat pe cumpărătorul ăsta", parte din vânzare, şi n-are nicio legătură
-- cu programul de recomandare între dealeri. La fel, sursa clientului
-- „Recomandare" din Lead-uri rămâne exact cum e.

-- Fişa de dealer din panou nu mai citeşte blocul de recomandări. Se rescrie
-- ÎNAINTE de ştergerea meselor: altfel, între cele două comenzi, orice
-- administrator care deschide o fişă ar primi „relation does not exist".
CREATE OR REPLACE FUNCTION public.admin_dealer_detail(p_dealer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_result jsonb;
  v_dealer_prefix text;
BEGIN
  IF NOT (SELECT public.is_saas_admin(auth.uid())) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  v_dealer_prefix := p_dealer_id::text || '/';

  SELECT jsonb_build_object(
    'dealership', to_jsonb(d.*) || jsonb_build_object(
      'logo_url', (SELECT ds.logo_url FROM public.dealership_settings ds WHERE ds.dealership_id = d.id LIMIT 1)
    ),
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
        'trial_ends_at', s.trial_ends_at,
        'stripe_customer_id', s.stripe_customer_id,
        'stripe_subscription_id', s.stripe_subscription_id,
        'cancelled_at', s.cancelled_at,
        'cancel_reason', s.cancel_reason,
        'activated_at', s.activated_at,
        'current_period_start', s.current_period_start,
        'created_at', s.created_at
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
    ), '[]'::jsonb),
    'team_members', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'email', p.email,
        'phone', p.phone,
        'avatar_url', p.avatar_url,
        'position', p.position,
        'is_active', p.is_active,
        'last_login', p.last_login,
        'created_at', p.created_at,
        'role', (SELECT ur.role FROM public.user_roles ur WHERE ur.user_id = p.id LIMIT 1)
      ) ORDER BY p.created_at) FROM public.profiles p WHERE p.dealership_id = d.id
    ), '[]'::jsonb),
    'module_stats', jsonb_build_object(
      'leads', (SELECT count(*) FROM public.sales_pipeline WHERE dealership_id = d.id),
      'test_drives', (SELECT count(*) FROM public.test_drives WHERE dealership_id = d.id),
      'contracts', (SELECT count(*) FROM public.contracts WHERE dealership_id = d.id),
      'invoices', (SELECT count(*) FROM public.invoices WHERE dealership_id = d.id),
      'tasks', (SELECT count(*) FROM public.tasks WHERE dealership_id = d.id),
      'service_orders', (SELECT count(*) FROM public.service_orders WHERE dealership_id = d.id),
      'notifications', (SELECT count(*) FROM public.notifications WHERE dealership_id = d.id),
      'features_enabled', (SELECT count(*) FROM public.dealership_features WHERE dealership_id = d.id AND enabled = true)
    ),
    'storage_usage', jsonb_build_object(
      'car_images', (SELECT count(*) FROM public.car_images ci JOIN public.cars c ON c.id = ci.car_id WHERE c.dealership_id = d.id),
      'car_documents', (SELECT count(*) FROM public.car_documents cd JOIN public.cars c ON c.id = cd.car_id WHERE c.dealership_id = d.id),
      'customer_documents', (SELECT count(*) FROM public.customer_documents WHERE dealership_id = d.id),
      'sale_documents', (SELECT count(*) FROM public.sale_documents sd JOIN public.sales s ON s.id = sd.sale_id WHERE s.dealership_id = d.id),
      'service_documents', (SELECT count(*) FROM public.service_documents sd JOIN public.service_orders so ON so.id = sd.service_order_id WHERE so.dealership_id = d.id),
      'contract_attachments', (SELECT count(*) FROM public.contract_attachments ca JOIN public.contracts c ON c.id = ca.contract_id WHERE c.dealership_id = d.id),
      'task_attachments', (SELECT count(*) FROM public.task_attachments ta JOIN public.tasks t ON t.id = ta.task_id WHERE t.dealership_id = d.id),
      'bytes_used', COALESCE((
        SELECT sum((o.metadata->>'size')::bigint)
        FROM storage.objects o
        WHERE o.name LIKE v_dealer_prefix || '%'
      ), 0),
      'buckets', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'bucket', t.bucket_id, 'count', t.cnt, 'bytes', t.bytes
        ) ORDER BY t.bytes DESC)
        FROM (
          SELECT o.bucket_id,
                 count(*) AS cnt,
                 COALESCE(sum((o.metadata->>'size')::bigint), 0) AS bytes
          FROM storage.objects o
          WHERE o.name LIKE v_dealer_prefix || '%'
          GROUP BY o.bucket_id
        ) t
      ), '[]'::jsonb)
    ),
    'integrations', jsonb_build_object(
      'anaf', (
        SELECT jsonb_build_object(
          -- Tokenul stă acum în `dealership_spv_credentials`. COALESCE fiindcă
          -- asta e o subinterogare pe ALTĂ tabelă: dacă rândul lipseşte,
          -- răspunsul corect la „e conectat?" e „nu", nu „nu ştiu".
          'connected', COALESCE((
            SELECT sc.spv_token IS NOT NULL
            FROM public.dealership_spv_credentials sc
            WHERE sc.dealership_id = d.id
          ), false),
          'last_sync', ds.spv_last_synced_at,
          'last_sync_count', ds.spv_last_sync_count,
          'test_mode', ds.spv_test_mode,
          'token_expires_at', ds.spv_token_expires_at,
          'token_type', ds.anaf_token_type
        ) FROM public.dealership_settings ds WHERE ds.dealership_id = d.id LIMIT 1
      ),
      'stripe', (
        SELECT jsonb_build_object(
          'connected', s.stripe_customer_id IS NOT NULL,
          'customer_id', s.stripe_customer_id,
          'subscription_id', s.stripe_subscription_id
        ) FROM public.subscriptions s WHERE s.dealership_id = d.id
        ORDER BY s.created_at DESC LIMIT 1
      ),
      'email', jsonb_build_object(
        'status', d.email_status,
        'reason', d.email_status_reason,
        'changed_at', d.email_status_at
      )
    ),
    'onboarding', (
      SELECT jsonb_build_object(
        'is_complete', op.is_complete,
        'completed_steps', op.completed_steps,
        'total_steps', op.total_steps,
        'step_company_info', op.step_company_info,
        'step_fiscal_data', op.step_fiscal_data,
        'step_branding', op.step_branding,
        'step_first_car', op.step_first_car,
        'step_first_customer', op.step_first_customer,
        'step_invite_agent', op.step_invite_agent,
        'step_payment_method', op.step_payment_method,
        'completed_at', op.completed_at,
        'created_at', op.created_at
      ) FROM public.onboarding_progress op WHERE op.dealership_id = d.id LIMIT 1
    )
  ) INTO v_result
  FROM public.dealerships d
  WHERE d.id = p_dealer_id AND d.deleted_at IS NULL;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'dealership_not_found' USING HINT = p_dealer_id::text;
  END IF;

  RETURN v_result;
END;
$function$;

drop function if exists public.get_my_referral_code();
drop function if exists public.get_my_referral_stats();

drop table if exists public.referrals;
drop table if exists public.referral_codes;

delete from public.registrul_pastrarii where masa in ('referrals', 'referral_codes');
