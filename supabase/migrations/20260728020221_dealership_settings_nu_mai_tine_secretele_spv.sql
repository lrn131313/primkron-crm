-- Pasul 3, final: cele trei secrete ANAF dispar din `dealership_settings`.
--
-- Migrarea `20260728013916` le-a COPIAT în `dealership_spv_credentials`, dar
-- le-a lăsat şi în sursă. Măsurat acum: dealership-ul 9232710b… încă avea
-- `spv_token` şi `anaf_client_secret` în `dealership_settings`, iar politica de
-- SELECT de acolo („Users see own dealership settings") e pentru TOŢI membrii
-- dealerului, nu doar proprietarul. Cu alte cuvinte gaura era încă deschisă:
-- orice agent putea citi cheia firmei la ANAF. Ştergerea coloanelor o închide.
--
-- Ce NU se şterge şi de ce: `spv_token_saved_at`, `spv_token_expires_at`,
-- `spv_test_mode`, `anaf_client_id`, `anaf_token_type`, `spv_last_synced_at`,
-- `spv_last_sync_count` rămân — nu sunt secrete, iar interfaţa le afişează.

-- 1. Singurul consumator din bază al coloanei: RPC-ul de detaliu al dealerului
--    din panoul de administrare. Citeşte doar „conectat da/nu"; îl mutăm pe
--    tabela nouă. Restul corpului e neatins (md5 f19146ff… verificat înainte).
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
    'referral', jsonb_build_object(
      'code', (SELECT rc.code FROM public.referral_codes rc WHERE rc.dealership_id = d.id LIMIT 1),
      'max_uses', (SELECT rc.max_uses FROM public.referral_codes rc WHERE rc.dealership_id = d.id LIMIT 1),
      'referred_by', (
        SELECT jsonb_build_object(
          'dealership_id', r.referrer_dealership_id,
          'company_name', (SELECT rd.company_name FROM public.dealerships rd WHERE rd.id = r.referrer_dealership_id),
          'code', r.code,
          'activated_at', r.activated_at
        ) FROM public.referrals r WHERE r.referred_dealership_id = d.id LIMIT 1
      ),
      'referred_count', (SELECT count(*) FROM public.referrals WHERE referrer_dealership_id = d.id AND status = 'activated'),
      'pending_count', (SELECT count(*) FROM public.referrals WHERE referrer_dealership_id = d.id AND status <> 'activated')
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

-- 2. Ştergem coloanele. Fără CASCADE: dacă a mai rămas ceva agăţat de ele,
--    vreau să pice migrarea, nu să dispară obiectul dependent în tăcere.
ALTER TABLE public.dealership_settings
  DROP COLUMN spv_token,
  DROP COLUMN anaf_client_secret,
  DROP COLUMN anaf_refresh_token;

NOTIFY pgrst, 'reload schema';
