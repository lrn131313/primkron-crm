import { ArrowLeft, Loader2, LogIn, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useResendEmail } from '@/hooks/useResendEmail';
import { usePoartaCaptcha } from './poartaCaptcha';

interface EmailConfirmationPendingProps {
  email: string;
  onBack?: () => void;
}

export const EmailConfirmationPending = ({ email, onBack }: EmailConfirmationPendingProps) => {
  const { resend, isResending, cooldown } = useResendEmail(email);
  const captcha = usePoartaCaptcha();

  const handleCheckConfirmation = () => {
    window.location.href = '/';
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <div className="mx-auto w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
          <Mail className="w-8 h-8 text-primary" />
        </div>
        <CardTitle className="text-2xl">Verifică-ți emailul</CardTitle>
        <CardDescription className="text-base">
          Am trimis un link de confirmare la:
          <br />
          <span className="font-medium text-foreground">{email}</span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground text-center">
          Verifică inbox-ul (și folderul spam) și apasă pe link pentru a-ți activa contul.
        </p>

        {/* Fără poarta asta, Supabase respinge retrimiterea cu „captcha_failed"
            iar butonul ar minţi că a trimis. */}
        {cooldown === 0 && <div className="flex justify-center">{captcha.widget}</div>}

        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            await resend(captcha.jeton);
            captcha.reseteaza(); // jetonul e de unică folosinţă
          }}
          disabled={isResending || cooldown > 0 || !captcha.jeton}
        >
          {isResending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Se retrimite...
            </>
          ) : cooldown > 0 ? (
            `Retrimite (${cooldown}s)`
          ) : (
            'Retrimite email de confirmare'
          )}
        </Button>

        <Button variant="outline" className="w-full" onClick={handleCheckConfirmation}>
          <LogIn className="mr-2 h-4 w-4" />
          Am confirmat — mergi la autentificare
        </Button>

        <p className="text-xs text-muted-foreground text-center">
          Vei fi redirecționat către pagina de autentificare.
        </p>

        {onBack && (
          <Button variant="ghost" className="w-full" onClick={onBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Folosește altă adresă de email
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
