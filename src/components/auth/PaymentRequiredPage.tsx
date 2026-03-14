import { CreditCard, LogOut, Mail, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import logo from '@/assets/logos/logo-primkron.png';

export function PaymentRequiredPage() {
  const { signOut, refreshProfile } = useAuth();

  const handleSignOut = async () => {
    await signOut();
  };

  const handleRefresh = async () => {
    await refreshProfile();
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Logo" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
            <CreditCard className="h-8 w-8 text-amber-600" />
          </div>
          <CardTitle className="text-xl">Contul tău este în așteptare</CardTitle>
          <CardDescription className="text-base">
            Pentru a continua configurarea contului, te rugăm să finalizezi plata abonamentului.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="bg-muted/50 rounded-lg p-4 space-y-3">
            <p className="text-sm text-muted-foreground">
              După confirmarea plății, vei primi acces automat la platforma CRM.
            </p>
            <div className="flex items-center gap-2 text-sm">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">
                Pentru asistență: <a href="mailto:support@primkron.ro" className="text-primary hover:underline">support@primkron.ro</a>
              </span>
            </div>
          </div>

          <Button
            className="w-full"
            onClick={handleRefresh}
          >
            <RefreshCw className="h-4 w-4 mr-2" />
            Verifică din nou
          </Button>

          <Button
            variant="outline"
            className="w-full"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4 mr-2" />
            Deconectare
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
