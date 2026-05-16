import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle, Eye, EyeOff, Loader2, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import logo from '@/assets/logos/logo-primkron.png';
import { PasswordHint } from '@/components/auth/PasswordHint';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Parola trebuie să aibă minim 8 caractere')
      .refine((pwd) => /[A-Z]/.test(pwd), 'Parola trebuie să conțină cel puțin o literă mare')
      .refine((pwd) => /[a-z]/.test(pwd), 'Parola trebuie să conțină cel puțin o literă mică')
      .refine((pwd) => /[0-9]/.test(pwd), 'Parola trebuie să conțină cel puțin o cifră')
      .refine(
        (pwd) => /[^A-Za-z0-9]/.test(pwd),
        'Parola trebuie să conțină cel puțin un caracter special'
      ),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Parolele nu coincid',
    path: ['confirmPassword'],
  });

type ResetPasswordData = z.infer<typeof resetPasswordSchema>;

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isValidSession, setIsValidSession] = useState<boolean | null>(null);
  const [isInviteFlow, setIsInviteFlow] = useState(false);
  const listenerFiredRef = useRef(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordData>({
    resolver: zodResolver(resetPasswordSchema),
  });

  useEffect(() => {
    // Register listener FIRST (before any async work) to avoid missing PASSWORD_RECOVERY event
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, _session) => {
      if (event === 'PASSWORD_RECOVERY') {
        listenerFiredRef.current = true;
        setIsValidSession(true);
      }
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        // Invite flow triggers SIGNED_IN or INITIAL_SESSION
        const hash = window.location.hash;
        if (hash.includes('type=invite')) {
          listenerFiredRef.current = true;
          setIsValidSession(true);
          setIsInviteFlow(true);
        }
      }
    });

    // Then check session (async)
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      // Check URL for recovery token (Supabase adds this)
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const accessToken = hashParams.get('access_token');
      const type = hashParams.get('type');

      if (listenerFiredRef.current) {
        // Listener already set the valid state, don't override
        return;
      }

      if ((type === 'recovery' || type === 'invite') && accessToken) {
        // Valid recovery or invite link (implicit flow with hash params)
        setIsValidSession(true);
        if (type === 'invite') {
          setIsInviteFlow(true);
        }
      } else if (session) {
        // PKCE flow: Supabase already exchanged the token server-side and set the session.
        // The hash is empty but user has a valid session after clicking the recovery link.
        setIsValidSession(true);
      } else {
        // No session and no hash params — truly invalid
        setIsValidSession(false);
      }
    };

    checkSession();

    return () => {
      subscription.unsubscribe();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const onSubmit = async (data: ResetPasswordData) => {
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.updateUser({
        password: data.password,
      });

      if (error) {
        if (error.message.includes('same as')) {
          setError('Noua parolă trebuie să fie diferită de cea actuală.');
        } else if (error.message.includes('weak')) {
          setError('Parola este prea slabă. Alege o parolă mai puternică.');
        } else {
          setError('A apărut o eroare la schimbarea parolei. Te rugăm să încerci din nou.');
        }
        return;
      }

      setSuccess(true);

      // Redirect to dashboard after 3 seconds (user stays logged in with new password)
      timeoutRef.current = setTimeout(() => {
        navigate('/dashboard', { replace: true });
      }, 3000);
    } catch (_err) {
      setError('A apărut o eroare neașteptată.');
    } finally {
      setIsLoading(false);
    }
  };

  // Loading state while checking session
  if (isValidSession === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Invalid or expired link
  if (isValidSession === false) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={logo} alt="Logo" className="h-10" />
            </div>
            <div className="flex justify-center">
              <div className="h-16 w-16 rounded-full bg-destructive/10 flex items-center justify-center">
                <XCircle className="h-8 w-8 text-destructive" />
              </div>
            </div>
            <CardTitle>Link invalid sau expirat</CardTitle>
            <CardDescription>
              Link-ul este invalid sau a expirat. Te rugăm să contactezi administratorul sau să
              soliciți un nou link.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" onClick={() => navigate('/')}>
              Înapoi la autentificare
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Success state
  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center space-y-4">
            <div className="flex justify-center">
              <img src={logo} alt="Logo" className="h-10" />
            </div>
            <div className="flex justify-center">
              <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle className="h-8 w-8 text-green-600" />
              </div>
            </div>
            <CardTitle>
              {isInviteFlow ? 'Parola a fost setată!' : 'Parola a fost schimbată!'}
            </CardTitle>
            <CardDescription>
              {isInviteFlow
                ? 'Contul tău este acum activ. Vei fi redirecționat către pagina de autentificare...'
                : 'Parola ta a fost actualizată cu succes. Vei fi redirecționat către pagina de autentificare...'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="w-full"
              onClick={async () => {
                if (timeoutRef.current) clearTimeout(timeoutRef.current);
                await supabase.auth.signOut();
                navigate('/');
              }}
            >
              Mergi la autentificare
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Reset password form
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <div className="flex justify-center">
            <img src={logo} alt="Logo" className="h-10" />
          </div>
          <CardTitle>
            {isInviteFlow ? 'Bine ai venit pe Primkron CRM!' : 'Resetare parolă'}
          </CardTitle>
          <CardDescription>
            {isInviteFlow
              ? 'Ai fost invitat să te alături echipei. Setează-ți parola pentru a continua.'
              : 'Introdu noua ta parolă.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {error && (
              <div className="p-3 text-sm text-destructive bg-destructive/10 rounded-md">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="password">Parolă nouă</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Minim 8 caractere"
                  {...register('password')}
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password ? (
                <p className="text-sm text-destructive">{errors.password.message}</p>
              ) : (
                <PasswordHint />
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmă parola nouă</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  placeholder="Repetă parola"
                  {...register('confirmPassword')}
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Ascunde parola' : 'Arată parola'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={isLoading}>
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Se schimbă parola...
                </>
              ) : (
                'Schimbă parola'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
