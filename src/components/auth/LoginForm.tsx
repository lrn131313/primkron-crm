import { Turnstile } from '@marsidev/react-turnstile';
import { AlertCircle, Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useResendEmail } from '@/hooks/useResendEmail';

const loginSchema = z.object({
  email: z.string().email('Adresa de email invalidă'),
  password: z.string().min(8, 'Parola trebuie să aibă minim 8 caractere'),
});

interface LoginFormProps {
  onForgotPassword?: () => void;
}

export const LoginForm = ({ onForgotPassword }: LoginFormProps) => {
  const turnstileSiteKey = '0x4AAAAAACqwwht14n4U_53l';
  const isLocalhost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showResendOption, setShowResendOption] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>(isLocalhost ? 'localhost-bypass' : '');
  const captchaRef = useRef<any>(null);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const { resend, isResending, cooldown } = useResendEmail(email);

  useEffect(() => {
    const handler = () => {
      setError('Contul tău a fost dezactivat. Contactează administratorul.');
      setIsSubmitting(false);
    };
    window.addEventListener('account-deactivated', handler);
    return () => window.removeEventListener('account-deactivated', handler);
  }, []);

  // Clear error when user edits email or password
  useEffect(() => {
    if (error) {
      setError(null);
      setShowResendOption(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate input
    const validation = loginSchema.safeParse({ email, password });
    if (!validation.success) {
      setError(validation.error.errors[0].message);
      return;
    }

    setIsSubmitting(true);

    try {
      const { error: signInError } = await signIn(
        email,
        password,
        isLocalhost ? undefined : captchaToken
      );
      if (!isLocalhost) {
        captchaRef.current?.reset();
        setCaptchaToken('');
      }

      if (signInError) {
        // Handle specific error messages
        if (signInError?.message?.includes('Invalid login credentials')) {
          setError('Email sau parolă incorecte');
          setShowResendOption(false);
        } else if (signInError?.message?.includes('Email not confirmed')) {
          setError(
            'Contul tău nu a fost confirmat. Verifică inbox-ul și folderul spam pentru email-ul de confirmare.'
          );
          setShowResendOption(true);
        } else {
          setError('A apărut o eroare. Încearcă din nou.');
          setShowResendOption(false);
        }
        setIsSubmitting(false);
        return;
      }

      // Navigate to index - it handles all gating (deactivated accounts will be
      // caught by AuthProvider's fetchUserData which signs out the user).
      setIsSubmitting(false);
      navigate('/', { replace: true });
    } catch (_err) {
      setError('A apărut o eroare neașteptată.');
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {error}
            {showResendOption && (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 ml-2 text-destructive underline"
                onClick={resend}
                disabled={isResending || cooldown > 0}
              >
                <Mail className="h-3 w-3 mr-1" />
                {isResending
                  ? 'Se retrimite...'
                  : cooldown > 0
                    ? `Retrimite (${cooldown}s)`
                    : 'Retrimite email-ul'}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="login-email">Email</Label>
        <Input
          id="login-email"
          type="email"
          inputMode="email"
          placeholder="exemplu@firma.ro"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          autoComplete="email"
          required
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password">Parolă</Label>
          {onForgotPassword && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs text-muted-foreground hover:text-primary"
              onClick={onForgotPassword}
            >
              Ai uitat parola?
            </Button>
          )}
        </div>
        <div className="relative">
          <Input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={isSubmitting}
            autoComplete="current-password"
            className="pr-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </div>

      {!isLocalhost && (
        <Turnstile
          ref={captchaRef}
          siteKey={turnstileSiteKey}
          onSuccess={(token) => setCaptchaToken(token)}
        />
      )}

      <Button type="submit" className="w-full" disabled={isSubmitting || !captchaToken}>
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Se autentifică...
          </>
        ) : (
          'Intră în cont'
        )}
      </Button>

      <p className="text-center text-sm text-muted-foreground pt-2">
        Aplicație dedicată personalului dealership-ului.
      </p>
    </form>
  );
};
