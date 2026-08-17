import { ArrowLeft, Copy, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMfa } from '@/hooks/useMfa';
import { aratEroarea } from '@/lib/aratEroarea';

interface MfaEnrollDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  /**
   * Friendly name attached to the TOTP factor. Defaults to "Primkron CRM"
   * (dealer surface). Admin surface passes "Primkron Admin" so the two
   * surfaces can coexist as separate factors and don't collide on the
   * `mfa_factors_user_friendly_name_unique` constraint.
   */
  friendlyName?: string;
}

type Step = 'loading' | 'scan' | 'verify';

export function MfaEnrollDialog({
  open,
  onOpenChange,
  onSuccess,
  friendlyName = 'Primkron CRM',
}: MfaEnrollDialogProps) {
  const { enroll, listFactors, unenroll, challengeAndVerify, isLoading } = useMfa();
  const [step, setStep] = useState<Step>('loading');
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [factorId, setFactorId] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // Guard: only run enroll ONCE per dialog open. Without this, an unstable
  // `onOpenChange` reference from the parent (e.g. inline arrow) re-triggers
  // the effect, which cleanups+re-enrolls, generating a new TOTP secret
  // every render and littering Google Authenticator with duplicates.
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      hasStartedRef.current = false;
      setStep('loading');
      setQrCode('');
      setSecret('');
      setFactorId('');
      setCode('');
      setError('');
      return;
    }

    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    const startEnroll = async () => {
      setStep('loading');

      // Pre-emptive cleanup: a previous abandoned enroll leaves an
      // unverified factor with the same friendly name → re-enroll would
      // fail with `mfa_factors_user_friendly_name_unique` (SQLSTATE 23505).
      //
      // CRITICAL: status must equal 'unverified'. A previous version
      // omitted this filter and silently deleted a just-verified factor
      // when the dialog remounted in the post-verify render cascade
      // (Supabase fires MFA_CHALLENGE_VERIFIED → AuthProvider resets
      // session refs → RequireAdminMfa re-renders → useQuery briefly
      // still returns `enrolled:false` from stale cache → PendingEnrollment
      // remounts → cleanup runs → verified factor wiped). Audit log shows
      // `factor_unenrolled` with `factor_status: "verified"`. Never again.
      //
      // We scan `all` AND `totp` because the SDK splits them inconsistently
      // (some versions filter `totp` to verified-only). We unenroll EVERY
      // matching stale factor, not just the first — a previous bug only
      // cleaned one and broke enrollment when 2+ accumulated.
      const cleanupByName = async (): Promise<boolean> => {
        const { data: existing } = await listFactors();
        const candidates = [...(existing?.all ?? []), ...(existing?.totp ?? [])];
        // Deduplicate by id (the two arrays can overlap).
        const seen = new Set<string>();
        const stale = candidates.filter((f) => {
          if (seen.has(f.id)) return false;
          seen.add(f.id);
          return (
            f.factor_type === 'totp' &&
            f.friendly_name === friendlyName &&
            f.status === 'unverified'
          );
        });
        if (stale.length === 0) return false;
        await Promise.all(stale.map((f) => unenroll(f.id)));
        return true;
      };

      await cleanupByName();

      let { data, error: enrollError } = await enroll(friendlyName);

      // Fallback: if enroll still fails with a name conflict, the proactive
      // sweep missed something (server-side filter, race, etc). Re-list with
      // the freshest server state and retry once.
      if (
        enrollError &&
        /already exists|name_conflict|duplicate key|23505/i.test(enrollError.message ?? '') &&
        (await cleanupByName())
      ) {
        const retry = await enroll(friendlyName);
        data = retry.data;
        enrollError = retry.error;
      }

      if (enrollError || !data) {
        aratEroarea(enrollError, 'Eroare la inițializarea 2FA');
        onOpenChange(false);
        return;
      }
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setFactorId(data.id);
      setStep('scan');
    };

    startEnroll();
  }, [open, enroll, listFactors, unenroll, onOpenChange, friendlyName]);

  useEffect(() => {
    if (step === 'verify' && inputRef.current) {
      inputRef.current.focus();
    }
  }, [step]);

  const handleVerify = async () => {
    setError('');
    if (code.length !== 6) {
      setError('Codul trebuie să aibă 6 cifre');
      return;
    }

    const { error: verifyError } = await challengeAndVerify(factorId, code);
    if (verifyError) {
      setError('Cod incorect. Verifică și încearcă din nou.');
      setCode('');
      inputRef.current?.focus();
      return;
    }

    toast.success('2FA activat cu succes!');
    onOpenChange(false);
    onSuccess();
  };

  const copySecret = () => {
    navigator.clipboard
      .writeText(secret)
      .then(() => toast.success('Secret copiat'))
      .catch(() => toast.error('Nu s-a putut copia'));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Activare 2FA
          </DialogTitle>
          <DialogDescription>
            {step === 'loading' && 'Se generează codul QR...'}
            {step === 'scan' &&
              'Scanează codul QR cu aplicația de autentificare (Google Authenticator, Authy, etc.)'}
            {step === 'verify' && 'Introdu codul din 6 cifre din aplicația de autentificare'}
          </DialogDescription>
        </DialogHeader>

        {step === 'loading' && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        )}

        {step === 'scan' && (
          <div className="space-y-4">
            <div className="flex justify-center rounded-md border bg-white p-4">
              <img src={qrCode} alt="QR Code 2FA" className="h-48 w-48" />
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                Sau introdu manual acest secret:
              </Label>
              <div className="flex gap-2">
                <Input value={secret} readOnly className="font-mono text-xs" />
                <Button variant="outline" size="icon" onClick={copySecret} className="shrink-0">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 'verify' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mfa-code">Cod de verificare</Label>
              <Input
                ref={inputRef}
                id="mfa-code"
                value={code}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setCode(val);
                  setError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && code.length === 6) handleVerify();
                }}
                placeholder="000000"
                className="text-center text-2xl font-mono tracking-[0.5em]"
                inputMode="numeric"
                autoComplete="one-time-code"
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          </div>
        )}

        <DialogFooter>
          {step === 'scan' && (
            <Button size="sm" onClick={() => setStep('verify')} className="h-8 w-full">
              Am scanat codul
            </Button>
          )}
          {step === 'verify' && (
            <div className="flex w-full gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  // Going back keeps the same factor (don't re-enroll) so
                  // the QR + secret stay matched to Authenticator entry.
                  setStep('scan');
                  setCode('');
                  setError('');
                }}
                disabled={isLoading}
                className="h-8 shrink-0"
              >
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Înapoi la QR
              </Button>
              <Button
                size="sm"
                onClick={handleVerify}
                disabled={code.length !== 6 || isLoading}
                className="h-8 flex-1"
              >
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                Verifică și activează
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
