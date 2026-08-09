-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- admin_dashboard_stats.totalUsers previously counted ALL active profiles
-- (count(*) FROM profiles WHERE is_active = true). That over-counts:
--   • the platform admin/founder (profiles.dealership_id IS NULL), and
--   • orphan profiles still pointing at a deleted dealership,
-- which made the dashboard KPI strip show 11 while every dealer-scoped surface
-- (Rapoarte, per-dealer table) showed 9. "Utilizatori" on the SaaS admin
-- dashboard means *dealer users on live tenants* — so JOIN to a non-deleted
-- dealership and exclude the operators/orphans. Every other field is unchanged.
CREATE OR REPLACE FUNCTION public.admin_dashboard_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
      )
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;;
