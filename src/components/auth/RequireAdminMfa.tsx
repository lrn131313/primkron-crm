import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback } from 'react';
import { Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useMfa } from '@/hooks/useMfa';
import { MfaEnrollDialog } from './MfaEnrollDialog';

const adminMfaQueryKey = (userId: string | undefined) => ['admin-mfa-enrollment', userId];

/**
 * Gates the admin surface on a verified TOTP factor. saas_admin users must
 * have 2FA enrolled (not just the option) — there is no skip.
 *
 * Two states matter:
 *   1. **Enrolled**: at least one TOTP factor with `status === 'verified'`.
 *      Subsequent logins trigger Supabase's AAL2 requirement, handled by
 *      the existing MfaVerifyScreen → mfaRequired flow in AuthProvider.
 *   2. **Not enrolled**: render a full-screen blocker with an
 *      always-open MfaEnrollDialog. Only a successful enrollment dismisses
 *      it; the only escape hatch is Deconectare.
 */
export const RequireAdminMfa = () => {
  const { user, signOut } = useAuth();
  const { listFactors } = useMfa();
  const queryClient = useQueryClient();

  const { data: mfaState, isLoading } = useQuery({
    queryKey: adminMfaQueryKey(user?.id),
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await listFactors();
      if (error) {
        // Fail-closed: MFA check failure → treat as not-enrolled so the
        // user is forced through enrollment again rather than silently
        // bypassed.
        return { enrolled: false, error: error.message };
      }
      // Accept ANY verified TOTP factor as proof of enrollment — the user
      // may have enrolled via dealer surface ("Primkron CRM") OR admin
      // surface ("Primkron Admin"). Both lock down the same auth account.
      const allFactors = [...(data?.all ?? []), ...(data?.totp ?? [])];
      const verified = allFactors.some((f) => f.factor_type === 'totp' && f.status === 'verified');
      return { enrolled: verified, error: null };
    },
  });

  // Optimistic enrollment confirmation: set the query data to enrolled=true
  // synchronously so the parent re-renders into <Outlet /> on the same tick.
  // This closes the post-verify window where the stale React Query cache
  // would still return `enrolled:false` and remount PendingEnrollment +
  // MfaEnrollDialog, whose cleanup deleted the just-verified factor.
  const handleEnrolled = useCallback(() => {
    queryClient.setQueryData(adminMfaQueryKey(user?.id), { enrolled: true, error: null });
  }, [queryClient, user?.id]);

  if (isLoading || !mfaState) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Se verifică 2FA…</p>
        </div>
      </div>
    );
  }

  if (!mfaState.enrolled) {
    return <PendingEnrollment onSignOut={signOut} onEnrolled={handleEnrolled} />;
  }

  return <Outlet />;
};

/**
 * Extracted so its `useCallback` handlers keep a stable identity across
 * renders. Inlining them in the parent caused MfaEnrollDialog to re-enroll
 * (new QR + new TOTP secret) on every parent re-render — that is what was
 * littering Google Authenticator with duplicate entries.
 */
const PendingEnrollment = ({
  onSignOut,
  onEnrolled,
}: {
  onSignOut: () => Promise<void> | void;
  onEnrolled: () => void;
}) => {
  // Dialog cannot be dismissed without successful enroll (or Deconectare).
  const handleOpenChange = useCallback(() => {
    /* intentionally blank */
  }, []);
  const handleSuccess = useCallback(() => {
    onEnrolled();
  }, [onEnrolled]);

  return (
    <>
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
        <div className="max-w-md text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">2FA obligatoriu</h1>
            <p className="text-sm text-muted-foreground">
              Consola Admin Primkron necesită autentificare în doi pași. Scanează codul QR cu o
              aplicație de autentificare (Google Authenticator, Authy, 1Password), apoi introdu
              codul de 6 cifre pentru a finaliza.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button variant="ghost" size="sm" onClick={onSignOut} className="text-muted-foreground">
              <LogOut className="h-4 w-4 mr-2" />
              Deconectare
            </Button>
          </div>
        </div>
      </div>

      <MfaEnrollDialog
        open
        friendlyName="Primkron Admin"
        onOpenChange={handleOpenChange}
        onSuccess={handleSuccess}
      />
    </>
  );
};

// Convenience re-export so consumers can render the icon inline without
// importing lucide separately. Kept lightweight on purpose.
export { ShieldCheck };
