import { useQuery } from '@tanstack/react-query';
import { Clock, Loader2, LogOut, RefreshCw, Wrench } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { supabase } from '@/integrations/supabase/client';
import { ROUTES } from '@/lib/routes';

interface ProtectedRouteProps {
  children?: React.ReactNode;
  allowedRoles?: ('saas_admin' | 'owner' | 'agent')[];
  requireOnboarding?: boolean;
}

export const ProtectedRoute = ({
  children,
  allowedRoles,
  requireOnboarding = true,
}: ProtectedRouteProps) => {
  const { user, role, isLoading: authLoading, isEmailConfirmed, mfaRequired, signOut } = useAuth();
  const { onboardingStatus, isLoading: onboardingLoading, refetch } = useOnboarding();
  const { data: subscription, isLoading: subLoading } = useSubscriptionStatus();
  const location = useLocation();

  // Check maintenance mode from system_settings
  // Fail-open: if the query fails (DB down), we allow access rather than locking everyone out
  const { data: maintenanceMode, isError: maintenanceError } = useQuery({
    queryKey: ['system-settings', 'maintenance_mode'],
    queryFn: async () => {
      // maybeSingle (not single): this runs for every authenticated user and even
      // briefly as anon during the auth bootstrap, when the RLS read filters to 0
      // rows. single() turns that 0-row case into a 406 console error on every load;
      // maybeSingle returns null and the fail-open default (no maintenance) applies.
      const { data, error } = await supabase
        .from('system_settings')
        .select('value')
        .eq('key', 'maintenance_mode')
        .maybeSingle();
      if (error) {
        console.warn('[ProtectedRoute] Failed to check maintenance_mode:', error.message);
        return false;
      }
      return data?.value === true || data?.value === 'true';
    },
    /* 🟥 Nu întrebăm baza ceva ce n-avem dreptul să întrebăm.
       De când `anon` nu mai atinge nicio masă (7 aug 2026), întrebarea asta
       pusă fără cont primeşte `401 permission denied for function
       get_my_dealership_id` — pentru că regula de acces a mesei o cheamă.
       Vizitatorul nelogat e trimis oricum la ecranul de intrare două rânduri
       mai jos, deci răspunsul nu se foloseşte nicăieri; rămânea doar eroarea
       roşie în consolă, la fiecare deschidere a unei adrese protejate. */
    enabled: !!user,
    staleTime: 30_000, // re-check every 30s
  });

  if (maintenanceError) {
    console.warn(
      '[ProtectedRoute] maintenance_mode query failed — defaulting to access allowed (fail-open)'
    );
  }

  if (
    authLoading ||
    (user && requireOnboarding && onboardingLoading) ||
    (user && role && role !== 'saas_admin' && subLoading)
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Se încarcă...</p>
          <span className="sr-only">Se încarcă pagina...</span>
        </div>
      </div>
    );
  }

  // Guard: never Navigate to "/" if already there (prevents infinite redirect loops)
  const notAtRoot = location.pathname !== '/';

  if (!user) {
    return notAtRoot ? <Navigate to="/" state={{ from: location }} replace /> : null;
  }

  // MFA verification pending — redirect to index which shows MfaVerifyScreen
  if (mfaRequired) {
    return notAtRoot ? <Navigate to="/" replace /> : null;
  }

  // Email not confirmed
  if (!isEmailConfirmed) {
    return notAtRoot ? <Navigate to="/" replace /> : null;
  }

  // If user exists but role is still null after auth loaded, show loader
  // (avoids redirect loop during the brief gap between session restore and profile fetch)
  if (user && !role && !authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="sr-only">Se încarcă...</span>
        </div>
      </div>
    );
  }

  // If specific roles are required, check them
  if (allowedRoles && !allowedRoles.includes(role as (typeof allowedRoles)[number])) {
    return notAtRoot ? <Navigate to="/" replace /> : null;
  }

  // Maintenance mode — block all non-admin users
  if (maintenanceMode && role !== 'saas_admin') {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center space-y-4 max-w-md mx-auto p-6">
          <Wrench className="h-12 w-12 mx-auto text-muted-foreground" />
          <h2 className="text-lg font-semibold">Platformă în mentenanță</h2>
          <p className="text-sm text-muted-foreground">
            Platforma este temporar indisponibilă pentru lucrări de mentenanță. Vă rugăm reveniți în
            curând.
          </p>
          <Button variant="ghost" size="sm" onClick={() => signOut()} className="rounded-md">
            <LogOut className="h-4 w-4 mr-2" />
            Deconectare
          </Button>
        </div>
      </div>
    );
  }

  // Subscription gate — mirror Index.tsx: an expired subscription (or none at
  // all) blocks the CRM. The '/' route renders SubscriptionExpiredPage /
  // NoSubscriptionPage with the pay/refresh actions. trial / active / grace /
  // suspended keep full access. saas_admin bypasses (the hook returns an
  // active status for them). The loader above waits out `subLoading` first.
  if (
    role !== 'saas_admin' &&
    (!subscription || subscription.state === 'expired' || subscription.state === 'no_subscription')
  ) {
    return notAtRoot ? <Navigate to="/" replace /> : null;
  }

  // If onboarding data failed to load after loading completed, deny access
  // This prevents bypassing payment/onboarding checks when onboardingStatus is null
  if (requireOnboarding && !onboardingLoading && !onboardingStatus && role !== 'saas_admin') {
    return notAtRoot ? <Navigate to="/" replace /> : null;
  }

  // Check onboarding if required
  if (
    requireOnboarding &&
    onboardingStatus &&
    !onboardingStatus.isComplete &&
    role !== 'saas_admin'
  ) {
    // Only owners can complete onboarding. Agents must wait for the owner to finish setup.
    // Guard: don't redirect if already on the configuration page (prevents a
    // loop if misconfigured). Ambele adrese contează: `/onboarding` mai există
    // ca alias, iar o filă rămasă acolo n-are voie să intre în buclă.
    if (role === 'owner') {
      if (location.pathname !== ROUTES.onboarding && location.pathname !== '/onboarding') {
        return <Navigate to={ROUTES.onboarding} replace />;
      }
      // Owner is on the configuration page - render it
      return children ? children : <Outlet />;
    }
    // Agent (or other non-owner roles) — show a waiting screen instead of redirecting to /onboarding
    const handleRefresh = async () => {
      await refetch();
    };

    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="text-center space-y-4 max-w-md mx-auto p-6">
          <Clock className="h-12 w-12 mx-auto text-muted-foreground" />
          <h2 className="text-lg font-semibold">Cont în configurare</h2>
          <p className="text-sm text-muted-foreground">
            Proprietarul dealership-ului nu a finalizat configurarea contului.
          </p>
          <div className="flex flex-col gap-2">
            <Button variant="outline" size="sm" onClick={handleRefresh} className="rounded-md">
              <RefreshCw className="h-4 w-4 mr-2" />
              Verifică din nou
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut} className="rounded-md">
              <LogOut className="h-4 w-4 mr-2" />
              Deconectare
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Contactează administratorul pentru mai multe detalii.
          </p>
        </div>
      </div>
    );
  }

  // Support both wrapper mode (children) and layout route mode (Outlet)
  return children ? children : <Outlet />;
};
