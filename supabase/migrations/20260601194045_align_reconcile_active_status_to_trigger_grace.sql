-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- ROOT-CAUSE FIX (review finding HIGH-1): dealerships.is_active was written by two
-- conflicting definitions. The real-time trigger sync_dealership_active_status() uses
--   status IN ('trial','active','suspended') AND current_period_end + INTERVAL '7 days' > now()
-- (grace-aware — matches the dealer ACCESS model in useSubscriptionStatus), while the
-- nightly reconcile_dealership_active_status() used a STRICTER predicate
--   status IN ('trial','active') AND current_period_end > now()
-- (no grace, no 'suspended'). So the stored column was "whatever wrote last" and the
-- nightly cron would flip it (e.g. a grace-period dealer counted active by the trigger
-- got deactivated at 00:10). is_active is an admin-reporting flag only (no RLS/access
-- gate reads it), so aligning the two writers is safe. Align reconcile()'s activate/
-- deactivate predicates to the trigger's grace-aware definition; keep the 90-day
-- soft-delete clause (c) unchanged. Then run it once so the column is consistent now.
CREATE OR REPLACE FUNCTION public.reconcile_dealership_active_status()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  -- a) Deactivate dealerships with no live (grace-aware) subscription
  UPDATE public.dealerships d
  SET is_active = false
  WHERE d.is_active = true
    AND d.deleted_at IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active', 'suspended')
        AND s.current_period_end + INTERVAL '7 days' > now()
    );

  -- b) Reactivate dealerships that DO have a live (grace-aware) subscription (drift fix)
  UPDATE public.dealerships d
  SET is_active = true
  WHERE d.is_active = false
    AND d.deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active', 'suspended')
        AND s.current_period_end + INTERVAL '7 days' > now()
    );

  -- c) Soft-delete dealerships inactive for >= 90 days (unchanged)
  UPDATE public.dealerships d
  SET deleted_at = now()
  WHERE d.is_active = false
    AND d.deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('expired', 'cancelled')
        AND s.current_period_end < now() - INTERVAL '90 days'
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.subscriptions s
      WHERE s.dealership_id = d.id
        AND s.status IN ('trial', 'active')
    );
END;
$function$;

-- Settle the stored column immediately so all admin surfaces are consistent now
-- (rather than waiting for the 00:10 cron).
SELECT public.reconcile_dealership_active_status();;
