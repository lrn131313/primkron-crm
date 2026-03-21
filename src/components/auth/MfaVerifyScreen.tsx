import { useEffect, useRef, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMfa } from '@/hooks/useMfa';
import { supabase } from '@/integrations/supabase/client';

interface MfaVerifyScreenProps {
  onVerified: () => void;
  onCancel: () => void;
}

export function MfaVerifyScreen({ onVerified, onCancel }: MfaVerifyScreenProps) {
  const { listFactors, challengeAndVerify, isLoading } = useMfa();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loadingFactors, setLoadingFactors] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadFactors = async () => {
      const { data } = await listFactors();
      const verifiedTotp = data?.totp?.find((f) => f.status === 'verified');
      if (verifiedTotp) {
        setFactorId(verifiedTotp.id);
      }
      setLoadingFactors(false);
    };
    loadFactors();
  }, [listFactors]);

  useEffect(() => {
    if (!loadingFactors && inputRef.current) {
      inputRef.current.focus();
    }
  }, [loadingFactors]);

  const handleVerify = async () => {
    if (!factorId || code.length !== 6) return;
    setError('');

    const { error: verifyError } = await challengeAndVerify(factorId, code);
    if (verifyError) {
      setError('Cod incorect. Verifică și încearcă din nou.');
      setCode('');
      inputRef.current?.focus();
      return;
    }

    // Record login event now that MFA is complete
    try {
      supabase.rpc('record_login_event' as string, {
        p_user_agent: navigator.userAgent,
      }).then(null, () => {});
    } catch { /* ignore */ }

    toast.success('Autentificare 2FA reușită');
    onVerified();
  };

  if (loadingFactors) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-6 w-6 text-primary" />
          </div>
          <CardTitle>Verificare în doi pași</CardTitle>
          <CardDescription>
            Introdu codul din 6 cifre din aplicația de autentificare
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mfa-login-code">Cod de verificare</Label>
            <Input
              ref={inputRef}
              id="mfa-login-code"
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

          <Button
            onClick={handleVerify}
            disabled={code.length !== 6 || isLoading}
            className="w-full"
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin mr-1.5" />}
            Verifică
          </Button>

          <Button
            variant="ghost"
            onClick={onCancel}
            className="w-full text-muted-foreground"
          >
            Înapoi la login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
