import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AdminAuthPage } from '@/components/auth/AdminAuthPage';
import { AuthPage } from '@/components/auth/AuthPage';
import { EmailConfirmationPending } from '@/components/auth/EmailConfirmationPending';
import { MfaVerifyScreen } from '@/components/auth/MfaVerifyScreen';
import { NoSubscriptionPage } from '@/components/subscription/NoSubscriptionPage';
import { ProvisioningPendingPage } from '@/components/subscription/ProvisioningPendingPage';
import { SubscriptionExpiredPage } from '@/components/subscription/SubscriptionExpiredPage';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { appUrl, isAdminSubdomain } from '@/lib/adminHost';
import { ROUTES } from '@/lib/routes';

const Spinner = ({ text = 'Se încarcă...' }: { text?: string }) => (
  <div className="flex min-h-screen items-center justify-center bg-background">
    <div className="flex flex-col items-center gap-4">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-muted-foreground">{text}</p>
    </div>
  </div>
);

const Index = () => {
  const {
    user,
    profile,
    role,
    isLoading: authLoading,
    isEmailConfirmed,
    mfaRequired,
    setMfaRequired,
    signOut,
    dealershipId,
  } = useAuth();
  const { onboardingStatus, isLoading: onboardingLoading } = useOnboarding();
  const {
    data: subscription,
    isLoading: subLoading,
    refetch: refetchSubscription,
  } = useSubscriptionStatus();
  const navigate = useNavigate();

  // Surface = which subdomain the user landed on. Stable for the lifetime
  // of this render — the hostname does not change without a full reload.
  const onAdminSurface = isAdminSubdomain();

  // Navigation via useEffect to avoid calling navigate during render
  useEffect(() => {
    if (authLoading || !user || !isEmailConfirmed || mfaRequired) return;

    // Admin subdomain: only saas_admin is allowed. Other roles get kicked
    // back to the dealer CRM (full-page nav because isolated origin).
    if (onAdminSurface) {
      if (role === 'saas_admin') {
        navigate('/administrare', { replace: true });
        return;
      }
      if (role) {
        toast.error('Acces interzis — această zonă este pentru staff Primkron.');
        signOut().then(() => {
          window.location.replace(appUrl('/'));
        });
        return;
      }
      // Role still loading — wait for next tick
      return;
    }

    // Dealer subdomain: saas_admin lands on the dealer dashboard (they may
    // also have an owner dealership for testing). Restricted /administrare
    // navigation is enforced by DealerRoutes.
    if (role === 'saas_admin') {
      navigate('/dashboard', { replace: true });
      return;
    }

    // No dealership → handled by render (NoSubscriptionPage)
    if (!dealershipId) return;

    // Still loading subscription or onboarding
    if (subLoading || onboardingLoading) return;

    // No subscription data, expired, or no_subscription → handled by render
    if (
      !subscription ||
      subscription.state === 'expired' ||
      subscription.state === 'no_subscription'
    )
      return;

    // Active/trial/grace/suspended — check onboarding
    if (onboardingStatus?.isComplete) {
      navigate('/dashboard', { replace: true });
    } else {
      navigate(ROUTES.onboarding, { replace: true });
    }
  }, [
    user,
    role,
    authLoading,
    isEmailConfirmed,
    mfaRequired,
    dealershipId,
    subLoading,
    onboardingLoading,
    subscription,
    onboardingStatus?.isComplete,
    navigate,
    onAdminSurface,
    signOut,
  ]);

  // MFA verification required
  if (user && mfaRequired) {
    return (
      <MfaVerifyScreen
        onVerified={() => setMfaRequired(false)}
        onCancel={async () => {
          await signOut();
        }}
      />
    );
  }

  // Loading auth
  if (authLoading) {
    return <Spinner />;
  }

  // Not logged in — admin surface gets its own login page so staff
  // immediately see they are on the restricted surface.
  if (!user) {
    return onAdminSurface ? <AdminAuthPage /> : <AuthPage />;
  }

  // User set but profile not yet loaded. Two cases: (a) self-serve signup whose
  // tenant provisioning (site webhook / /activ) hasn't landed the profile row
  // yet — billing state read from app_metadata (service-role-written, NOT the
  // user-forgeable user_metadata) → show the polling gate; (b) the login-flow
  // race (AuthProvider else branch doesn't set isLoading=true, so profile can
  // be null for a brief render) → spinner.
  if (!profile && !mfaRequired) {
    const billingStatus = user.app_metadata?.subscription_status as string | undefined;
    if (billingStatus === 'active' || billingStatus === 'trialing') {
      return <ProvisioningPendingPage />;
    }
    return <Spinner />;
  }

  // Email not confirmed
  if (!isEmailConfirmed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <EmailConfirmationPending email={user.email || ''} />
      </div>
    );
  }

  // Admin surface — if logged in but not saas_admin, the useEffect above
  // is signing them out; render a spinner in the meantime so we don't
  // briefly flash the dealer dashboard chrome.
  if (onAdminSurface) {
    return <Spinner />;
  }

  // saas_admin → spinner while navigating
  if (role === 'saas_admin') {
    return <Spinner />;
  }

  // Fişă fără firmă. Două situaţii care arată la fel şi se cer deosebite:
  //
  //  · A PLĂTIT, dar dealerul nu s-a născut încă (webhook-ul site-ului e pe
  //    drum; măsurat între 21 s şi 5 minute) → ecranul care aşteaptă şi
  //    reîncearcă. Starea de plată se citeşte din `app_metadata`, scrisă cu
  //    cheia de server — `user_metadata` s-ar putea falsifica din browser.
  //  · N-A PLĂTIT → e un lead care s-a logat; ecranul „n-ai abonament".
  //
  // 🟥 De când fişa se face la ÎNREGISTRARE (13 aug 2026), poarta de mai sus
  // (`!profile`) nu mai prinde primul caz: omul are fişă din clipa în care şi-a
  // făcut contul. Fără verificarea asta, cine tocmai a plătit ar citi „n-ai
  // abonament" minute în şir.
  if (!dealershipId) {
    const billingStatus = user.app_metadata?.subscription_status as string | undefined;
    if (billingStatus === 'active' || billingStatus === 'trialing') {
      return <ProvisioningPendingPage />;
    }
    return <NoSubscriptionPage onRefresh={refetchSubscription} />;
  }

  // Subscription or onboarding still loading
  if (subLoading || onboardingLoading) {
    return <Spinner />;
  }

  // No subscription data or no_subscription state
  if (!subscription || subscription.state === 'no_subscription') {
    return <NoSubscriptionPage onRefresh={refetchSubscription} />;
  }

  // Subscription expired
  if (subscription.state === 'expired') {
    return (
      <SubscriptionExpiredPage
        planName={subscription.planName}
        planCode={subscription.planCode}
        role={role}
        onRefresh={refetchSubscription}
      />
    );
  }

  // Active/trial/grace/suspended — spinner while useEffect navigates
  return <Spinner />;
};

export default Index;
