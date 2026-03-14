import { useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Turnstile } from '@marsidev/react-turnstile';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';

const registerSchema = z.object({
  email: z.string().email('Adresa de email nu este validă'),
  password: z.string().min(8, 'Parola trebuie să aibă minim 8 caractere'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Parolele nu coincid',
  path: ['confirmPassword'],
});

type RegisterFormData = z.infer<typeof registerSchema>;

interface RegisterFormProps {
  onSuccess: (email: string) => void;
}

export const RegisterForm = ({ onSuccess }: RegisterFormProps) => {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const { signUp } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string>('');
  const captchaRef = useRef<any>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await signUp(data.email, data.password, isLocalhost ? undefined : captchaToken);
      captchaRef.current?.reset();
      setCaptchaToken('');

      // Verifică dacă există eroare explicită
      if (result.error) {
        const msg = (result.error?.message || '').toLowerCase();
        
        if (msg.includes('already registered') || msg.includes('user already registered')) {
          setError('Contul nu a putut fi creat. Dacă ai deja un cont, te rugăm să te autentifici.');
        } else if (msg.includes('signup_disabled')) {
          setError('Înregistrarea este momentan dezactivată. Contactează administratorul.');
        } else if (msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
          setError('Prea multe încercări. Te rugăm să aștepți câteva minute și să încerci din nou.');
        } else if (msg.includes('email') && !msg.includes('rate')) {
          setError('Adresa de email nu este validă sau nu poate fi utilizată.');
        } else {
          setError('A apărut o eroare la înregistrare. Te rugăm să încerci din nou.');
        }
        return;
      }

      // Accesăm corect datele din răspunsul Supabase
      const signUpData = result.data as {
        user: {
          id: string;
          email: string;
          identities?: Array<{ id: string; provider: string }>;
          email_confirmed_at?: string | null;
        } | null;
        session: unknown;
      } | null;
      
      const user = signUpData?.user;

      // Verifică dacă email-ul există deja (identities array gol)
      // IMPORTANT: Supabase nu include email_confirmed_at în răspunsul pentru signup-uri duplicate
      // deci nu putem determina sigur dacă emailul e confirmat sau nu
      if (user && user.identities !== undefined) {
        if (user.identities.length === 0) {
          // Email-ul există deja în sistem - afișăm mesaj generic
          setError('Contul nu a putut fi creat. Dacă ai deja un cont, te rugăm să te autentifici.');
          return;
        }
      }

      // Înregistrare reușită - afișează pagina de confirmare email
      onSuccess(data.email);
    } catch (err) {
      setError('A apărut o eroare neașteptată.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {error && (
        <Alert variant="destructive" className="rounded-md">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          placeholder="exemplu@email.com"
          {...register('email')}
          disabled={isLoading}
        />
        {errors.email && (
          <p className="text-sm text-destructive">{errors.email.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">Parolă</Label>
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
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.password && (
          <p className="text-sm text-destructive">{errors.password.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirmă parola</Label>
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
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={showConfirmPassword ? 'Ascunde parola' : 'Arată parola'}
          >
            {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.confirmPassword && (
          <p className="text-sm text-destructive">{errors.confirmPassword.message}</p>
        )}
      </div>

      {!isLocalhost && (
        <Turnstile
          ref={captchaRef}
          siteKey="0x4AAAAAACqwwht14n4U_53l"
          onSuccess={(token) => setCaptchaToken(token)}
        />
      )}

      <Button type="submit" className="w-full" disabled={isLoading || (!isLocalhost && !captchaToken)}>
        {isLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Se creează contul...
          </>
        ) : (
          'Creează cont'
        )}
      </Button>
    </form>
  );
};
