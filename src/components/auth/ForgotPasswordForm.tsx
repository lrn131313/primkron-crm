import { useState, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Turnstile } from '@marsidev/react-turnstile';
import { Loader2, ArrowLeft, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

const forgotPasswordSchema = z.object({
  email: z.string().email('Adresa de email nu este validă'),
});

type ForgotPasswordData = z.infer<typeof forgotPasswordSchema>;

interface ForgotPasswordFormProps {
  onBack: () => void;
}

export const ForgotPasswordForm = ({ onBack }: ForgotPasswordFormProps) => {
  const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string>('');
  const captchaRef = useRef<any>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordData>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordData) => {
    setIsLoading(true);
    setError(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(data.email, {
        redirectTo: `${window.location.origin}/reset-password`,
        captchaToken: isLocalhost ? undefined : captchaToken,
      });
      captchaRef.current?.reset();
      setCaptchaToken('');

      if (error) {
        if (error.message.includes('rate limit')) {
          setError('Prea multe încercări. Te rugăm să aștepți câteva minute.');
        } else {
          setError('A apărut o eroare. Te rugăm să încerci din nou.');
        }
        return;
      }

      setSubmittedEmail(data.email);
      setSuccess(true);
    } catch (err) {
      setError('A apărut o eroare neașteptată.');
    } finally {
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Mail className="h-8 w-8 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-semibold">Verifică email-ul</h3>
            <p className="text-sm text-muted-foreground mt-2">
              Am trimis un link de resetare a parolei la:
            </p>
            <p className="text-sm font-medium mt-1">{submittedEmail}</p>
          </div>
        </div>

        <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground">
          <p>Nu ai primit email-ul?</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Verifică folderul Spam sau Junk</li>
            <li>Asigură-te că adresa de email este corectă</li>
            <li>Așteaptă câteva minute și încearcă din nou</li>
          </ul>
        </div>

        <Button variant="outline" className="w-full" onClick={onBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la autentificare
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h3 className="text-lg font-semibold">Ai uitat parola?</h3>
        <p className="text-sm text-muted-foreground">
          Introdu adresa de email și îți vom trimite un link pentru a reseta parola.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <div className="p-3 text-sm text-destructive bg-destructive/10 rounded-md">
            {error}
          </div>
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
              Se trimite...
            </>
          ) : (
            'Trimite link de resetare'
          )}
        </Button>

        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={onBack}
          disabled={isLoading}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Înapoi la autentificare
        </Button>
      </form>
    </div>
  );
};
