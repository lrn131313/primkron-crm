import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthPage } from '@/components/auth/AuthPage';
import { EmailConfirmationPending } from '@/components/auth/EmailConfirmationPending';
import { MfaVerifyScreen } from '@/components/auth/MfaVerifyScreen';
import { NoSubscriptionPage } from '@/components/subscription/NoSubscriptionPage';
import { SubscriptionExpiredPage } from '@/components/subscription/SubscriptionExpiredPage';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';
import { useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';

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

  // Navigation via useEffect to avoid calling navigate during render
  useEffect(() => {
    if (authLoading || !user || !isEmailConfirmed || mfaRequired) return;

    // Invited user who hasn't set password yet → send to set-password
    // user_metadata.invited is set by Supabase inviteUserByEmail
    if (user.user_metadata?.invited === true) {
      navigate('/set-password', { replace: true });
      return;
    }

    // saas_admin → dashboard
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
      navigate('/onboarding', { replace: true });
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

  // Not logged in
  if (!user) {
    return <AuthPage />;
  }

  // User set but profile not yet loaded (login flow race — AuthProvider else branch
  // doesn't set isLoading=true, so profile can be null for a brief render)
  if (!profile && !mfaRequired) {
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

  // saas_admin → spinner while navigating
  if (role === 'saas_admin') {
    return <Spinner />;
  }

  // No dealership → no subscription page
  if (!dealershipId) {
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
        role={role}
        onRefresh={refetchSubscription}
      />
    );
  }

  // Active/trial/grace/suspended — spinner while useEffect navigates
  return <Spinner />;
};

export default Index;
