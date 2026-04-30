import { Copy, Loader2, ShieldCheck } from 'lucide-react';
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

interface MfaEnrollDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

type Step = 'loading' | 'scan' | 'verify';

export function MfaEnrollDialog({ open, onOpenChange, onSuccess }: MfaEnrollDialogProps) {
  const { enroll, listFactors, unenroll, challengeAndVerify, isLoading } = useMfa();
  const [step, setStep] = useState<Step>('loading');
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [factorId, setFactorId] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setStep('loading');
      setQrCode('');
      setSecret('');
      setFactorId('');
      setCode('');
      setError('');
      return;
    }

    const startEnroll = async () => {
      setStep('loading');

      // Pre-emptive cleanup: a previous abandoned enroll leaves an unverified
      // factor with the same friendly name → re-enroll would fail with
      // `mfa_factor_name_conflict`. We scan `all` (not just `totp`) because
      // some SDK versions filter `totp` to verified factors only.
      const cleanupByName = async (): Promise<boolean> => {
        const { data: existing } = await listFactors();
        const candidates = [...(existing?.all ?? []), ...(existing?.totp ?? [])];
        const stale = candidates.find(
          (f) => f.factor_type === 'totp' && f.friendly_name === 'Primkron CRM'
        );
        if (!stale) return false;
        await unenroll(stale.id);
        return true;
      };

      await cleanupByName();

      let { data, error: enrollError } = await enroll('Primkron CRM');

      // Fallback: if enroll still fails with a name conflict, the proactive
      // sweep missed something (server-side filter, race, etc). Re-list with
      // the freshest server state and retry once.
      if (
        enrollError &&
        /already exists|name_conflict/i.test(enrollError.message ?? '') &&
        (await cleanupByName())
      ) {
        const retry = await enroll('Primkron CRM');
        data = retry.data;
        enrollError = retry.error;
      }

      if (enrollError || !data) {
        toast.error(enrollError?.message || 'Eroare la inițializarea 2FA');
        onOpenChange(false);
        return;
      }
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setFactorId(data.id);
      setStep('scan');
    };

    startEnroll();
  }, [open, enroll, listFactors, unenroll, onOpenChange]);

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
            <Button
              size="sm"
              onClick={handleVerify}
              disabled={code.length !== 6 || isLoading}
              className="h-8 w-full"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Verifică și activează
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
