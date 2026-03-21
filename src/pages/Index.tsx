import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthPage } from '@/components/auth/AuthPage';
import { EmailConfirmationPending } from '@/components/auth/EmailConfirmationPending';
import { MfaVerifyScreen } from '@/components/auth/MfaVerifyScreen';
import { PaymentRequiredPage } from '@/components/auth/PaymentRequiredPage';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';

const Index = () => {
  const {
    user,
    role,
    isLoading: authLoading,
    isEmailConfirmed,
    mfaRequired,
    setMfaRequired,
    ensureDealershipExists,
    refreshProfile,
    signOut,
  } = useAuth();
  const { onboardingStatus, isLoading: onboardingLoading } = useOnboarding();
  const navigate = useNavigate();
  const isCreatingRef = useRef(false);
  const hasNavigatedRef = useRef(false);
  const [createError, setCreateError] = useState(false);

  // Stable refs for functions that may change on every render
  const ensureDealershipExistsRef = useRef(ensureDealershipExists);
  const refreshProfileRef = useRef(refreshProfile);
  const signOutRef = useRef(signOut);
  useEffect(() => {
    ensureDealershipExistsRef.current = ensureDealershipExists;
  }, [ensureDealershipExists]);
  useEffect(() => {
    refreshProfileRef.current = refreshProfile;
  }, [refreshProfile]);
  useEffect(() => {
    signOutRef.current = signOut;
  }, [signOut]);

  // Extract stable primitive values to avoid re-triggering on object reference changes
  const onboardingDealershipId = onboardingStatus?.dealershipId ?? null;
  const onboardingIsComplete = onboardingStatus?.isComplete ?? false;
  const onboardingHasPayment = onboardingStatus?.hasPaymentAccess ?? false;

  useEffect(() => {
    let isMounted = true;

    const handleSetup = async () => {
      // Prevent re-navigation after already navigating
      if (hasNavigatedRef.current) return;

      // Not logged in - show AuthPage
      if (!authLoading && !user) {
        return;
      }

      // MFA pending — don't navigate, render MfaVerifyScreen instead
      if (mfaRequired) {
        return;
      }

      // User is logged in and email is confirmed
      if (user && isEmailConfirmed && !onboardingLoading) {
        // SaaS admins don't need dealerships - redirect to dashboard
        if (role === 'saas_admin') {
          hasNavigatedRef.current = true;
          navigate('/dashboard', { replace: true });
          return;
        }

        // NEW USER: No dealership yet - create one
        // This handles users who just confirmed email and have no profile/role yet
        if (!onboardingDealershipId && !isCreatingRef.current) {
          isCreatingRef.current = true;
          try {
            const dealershipId = await ensureDealershipExistsRef.current();

            if (!isMounted) return;

            // RPC returns null for saas_admin (they don't need dealerships)
            // Refresh profile to get role, then let the next cycle handle routing
            if (!dealershipId) {
              await refreshProfileRef.current();
              isCreatingRef.current = false;
              return;
            }

            // Force reload to get fresh state after dealership creation
            window.location.reload();
          } catch {
            if (isMounted) {
              isCreatingRef.current = false;
              setCreateError(true);
            }
          }
          return;
        }

        // Has dealership - check payment access FIRST (before isComplete),
        // because access can be revoked at any time even after onboarding completes.
        // If we checked isComplete first, a revoked user would be navigated to /dashboard
        // and ProtectedRoute would bounce them back, creating a redirect loop.
        if (onboardingDealershipId) {
          // Step 1: Payment access check (highest priority gate)
          if (!onboardingHasPayment) {
            // No payment access - render PaymentRequiredPage below, do not navigate
            return;
          }

          // Step 2: Only reach here if payment access is confirmed
          if (onboardingIsComplete) {
            hasNavigatedRef.current = true;
            navigate('/dashboard', { replace: true });
            return;
          }

          // Has payment access but onboarding not complete - go to onboarding
          hasNavigatedRef.current = true;
          navigate('/onboarding', { replace: true });
          return;
        }
      }
    };

    handleSetup();
    return () => {
      isMounted = false;
    };
  }, [
    user,
    role,
    authLoading,
    isEmailConfirmed,
    mfaRequired,
    onboardingDealershipId,
    onboardingIsComplete,
    onboardingHasPayment,
    onboardingLoading,
    navigate,
  ]);

  // MFA verification required after login (check BEFORE loading to avoid spinner blocking)
  if (user && mfaRequired) {
    return (
      <MfaVerifyScreen
        onVerified={() => setMfaRequired(false)}
        onCancel={async () => {
          await signOut();
          // mfaRequired is reset in AuthProvider's onAuthStateChange sign-out handler
        }}
      />
    );
  }

  // Show loading while checking auth state
  if (authLoading || (user && !createError && (onboardingLoading || isCreatingRef.current))) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">
            {isCreatingRef.current ? 'Se configurează contul...' : 'Se încarcă...'}
          </p>
        </div>
      </div>
    );
  }

  // Error creating dealership - show retry UI
  if (createError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background gap-4">
        <p className="text-destructive">
          Eroare la configurarea contului. Te rugăm să încerci din nou.
        </p>
        <Button onClick={() => window.location.reload()}>Reîncearcă</Button>
      </div>
    );
  }

  // Not logged in - show auth page
  if (!user) {
    return <AuthPage />;
  }

  // Logged in but email not confirmed
  if (!isEmailConfirmed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <EmailConfirmationPending email={user.email || ''} />
      </div>
    );
  }

  // Has dealership but no payment access - show payment required
  // BUT saas_admin bypasses this check
  if (
    role !== 'saas_admin' &&
    onboardingStatus?.dealershipId &&
    !onboardingStatus.hasPaymentAccess
  ) {
    return <PaymentRequiredPage />;
  }

  // Default loading state (should not reach here normally)
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
    </div>
  );
};

export default Index;
