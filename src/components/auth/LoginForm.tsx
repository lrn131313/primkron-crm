import { Turnstile } from '@marsidev/react-turnstile';
import { Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useResendEmail } from '@/hooks/useResendEmail';
import { supabase } from '@/integrations/supabase/client';
import { preiaMotivulDelogarii } from '@/lib/motivDelogare';
import { CHEIE_TURNSTILE } from './poartaCaptcha';

const loginSchema = z.object({
  email: z.string().email('Adresa de email invalidă'),
  password: z.string().min(1, 'Introdu parola'),
});

interface LoginFormProps {
  onForgotPassword?: () => void;
  /**
   * `dealer` (default) shows the full form: email + password + Turnstile
   * + Google OAuth + dealer-staff footer copy.
   * `admin` strips the form to strict email + password + Turnstile only.
   * No third-party providers, no dealer-copy footer — admin staff must
   * use Primkron-issued credentials and TOTP (enforced downstream).
   */
  variant?: 'dealer' | 'admin';
}

export const LoginForm = ({ onForgotPassword, variant = 'dealer' }: LoginFormProps) => {
  /* 🟥 Ocolul pe localhost a fost SCOS pe 9 aug 2026.
     De când captcha e impusă în Supabase, „nu trimite jeton pe localhost"
     înseamnă „nu te poţi autentifica pe localhost": uşa răspunde
     `400 captcha_failed` de fiecare dată. Ocolul nu mai ocolea nimic — doar
     ascundea motivul.
     Widgetul se arată acum peste tot. Merge pe orice gazdă trecută în
     Cloudflare → Turnstile → Hostname Management; acolo sunt
     `app.primkron.ro`, `admin.primkron.ro` şi `localhost`.
     ⚠️ `127.0.0.1`, `admin.localhost` şi tunelurile `*.trycloudflare.com` sunt
     gazde DIFERITE pentru Turnstile — dacă le foloseşti, adaugă-le şi pe ele
     (widgetul are 10 locuri, 3 ocupate). Altfel nu e o regresie: erau blocate
     oricum de Supabase. */
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>('');
  const captchaRef = useRef<any>(null);
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const { resend, isResending, cooldown } = useResendEmail(email);

  /* Biletul lăsat de o delogare automată (sesiune expirată). Se citeşte AICI,
     la montarea ecranului de login, fiindcă în clipa deciziei ecranul ăsta încă
     nu exista — vezi `src/lib/motivDelogare.ts`. */
  useEffect(() => {
    const motiv = preiaMotivulDelogarii();
    if (motiv) toast.info(motiv, { duration: 10000 });
  }, []);

  useEffect(() => {
    const deactivatedHandler = () => {
      toast.error('Contul tău a fost dezactivat. Contactează administratorul.');
      setIsSubmitting(false);
    };
    const oauthNoAccountHandler = () => {
      toast.error(
        'Nu există un cont asociat cu acest email. Contactează administratorul dealership-ului pentru a primi acces.',
        {
          duration: 8000,
        }
      );
      setIsSubmitting(false);
    };
    window.addEventListener('account-deactivated', deactivatedHandler);
    window.addEventListener('oauth-no-account', oauthNoAccountHandler);
    return () => {
      window.removeEventListener('account-deactivated', deactivatedHandler);
      window.removeEventListener('oauth-no-account', oauthNoAccountHandler);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate input
    const validation = loginSchema.safeParse({ email, password });
    if (!validation.success) {
      toast.error(validation.error.errors[0].message);
      return;
    }

    setIsSubmitting(true);

    try {
      const { error: signInError } = await signIn(email, password, captchaToken);
      // Jetonul e de unică folosinţă: consumat de încercarea de mai sus.
      captchaRef.current?.reset();
      setCaptchaToken('');

      if (signInError) {
        if (signInError?.message?.includes('Invalid login credentials')) {
          toast.error('Email sau parolă incorecte');
        } else if (signInError?.message?.includes('Email not confirmed')) {
          toast.error('Contul tău nu a fost confirmat. Verifică inbox-ul și folderul spam.', {
            duration: 8000,
            action: {
              label: 'Retrimite',
              /* Jetonul de la login s-a consumat deja (şi a fost şters mai sus),
                 aşa că se cere unul PROASPĂT de la widget. `getResponsePromise`
                 aşteaptă până când Turnstile rezolvă din nou — altfel butonul
                 ar pleca cu mâna goală şi Supabase ar răspunde
                 „captcha_failed", pe care omul n-are cum să-l înţeleagă. */
              onClick: async () => {
                const jeton = await captchaRef.current?.getResponsePromise().catch(() => undefined);
                if (!jeton) {
                  toast.error('Verificarea anti-robot n-a putut fi făcută. Reîncarcă pagina.');
                  return;
                }
                await resend(jeton);
                captchaRef.current?.reset();
              },
            },
          });
        } else {
          toast.error('A apărut o eroare. Încearcă din nou.');
        }
        setIsSubmitting(false);
        return;
      }

      // Navigate to index - it handles all gating (deactivated accounts will be
      // caught by AuthProvider's fetchUserData which signs out the user).
      setIsSubmitting(false);
      navigate('/', { replace: true });
    } catch (_err) {
      toast.error('A apărut o eroare neașteptată.');
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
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

      <Turnstile
        ref={captchaRef}
        siteKey={CHEIE_TURNSTILE}
        onSuccess={(token) => setCaptchaToken(token)}
      />

      <Button type="submit" className="w-full rounded-md" disabled={isSubmitting || !captchaToken}>
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Se autentifică...
          </>
        ) : (
          'Intră în cont'
        )}
      </Button>

      {variant === 'dealer' && (
        <>
          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">sau</span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full rounded-md gap-2"
            disabled={isSubmitting}
            onClick={async () => {
              const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: {
                  redirectTo: `${window.location.origin}/`,
                },
              });
              if (error) {
                toast.error('Eroare la autentificarea cu Google');
              }
            }}
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" role="img" aria-label="Google">
              <title>Google</title>
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Continuă cu Google
          </Button>

          <p className="text-center text-sm text-muted-foreground pt-2">
            Aplicație dedicată personalului dealership-ului.
          </p>
        </>
      )}
    </form>
  );
};
