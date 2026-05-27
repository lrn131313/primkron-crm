import { useQuery } from '@tanstack/react-query';
import { Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useMfa } from '@/hooks/useMfa';
import { MfaEnrollDialog } from './MfaEnrollDialog';

/**
 * Gates the admin surface on a verified TOTP factor. saas_admin users must
 * have 2FA enrolled (not just the option) — there is no skip.
 *
 * Two states matter:
 *   1. **Enrolled**: at least one TOTP factor with `status === 'verified'`.
 *      Subsequent logins will trigger Supabase's AAL2 requirement, which
 *      is handled by the existing MfaVerifyScreen → mfaRequired flow.
 *   2. **Not enrolled**: render a full-screen blocker with an
 *      always-open MfaEnrollDialog. Only a successful enrollment dismisses
 *      it; the only escape hatch is Deconectare.
 */
export const RequireAdminMfa = () => {
  const { user, signOut } = useAuth();
  const { listFactors } = useMfa();

  const {
    data: mfaState,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['admin-mfa-enrollment', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await listFactors();
      if (error) {
        // Fail-closed: treat MFA check failure as not-enrolled so the user
        // is forced through enrollment again rather than silently bypassed.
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
                aplicație de autentificare (Google Authenticator, Authy, 1Password) pentru a
                continua.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button variant="ghost" size="sm" onClick={signOut} className="text-muted-foreground">
                <LogOut className="h-4 w-4 mr-2" />
                Deconectare
              </Button>
            </div>
          </div>
        </div>

        <MfaEnrollDialog
          open
          friendlyName="Primkron Admin"
          onOpenChange={() => {
            // No-op — dialog cannot be dismissed without successful enroll
            // (or sign-out via the button above).
          }}
          onSuccess={() => {
            refetch();
          }}
        />
      </>
    );
  }

  // MFA enrolled + AAL2 already verified (admin sessions force AAL2 on
  // every sign-in). Show a one-time confirmation toast via the icon in the
  // header (handled inside AdminLayout); just pass through here.
  return <Outlet />;
};

// Convenience re-export so consumers can render the icon inline without
// importing lucide separately. Kept lightweight on purpose.
export { ShieldCheck };
