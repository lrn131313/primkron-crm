import { CreditCard, ExternalLink, LogOut, RefreshCw } from 'lucide-react';
import logo from '@/assets/logos/logo-primkron.png';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { LINK_PRETURI } from '@/lib/marketingLinks';

interface NoSubscriptionPageProps {
  onRefresh: () => void;
}

export function NoSubscriptionPage({ onRefresh }: NoSubscriptionPageProps) {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Primkron" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center">
            <CreditCard className="h-8 w-8 text-amber-600" />
          </div>
          <CardTitle className="text-xl">Ai nevoie de un abonament activ</CardTitle>
          <CardDescription className="text-base">
            Pentru a accesa platforma CRM, ai nevoie de un abonament activ.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button className="w-full" asChild>
            <a href={LINK_PRETURI} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-2" />
              Vezi planurile
            </a>
          </Button>
          <Button variant="outline" className="w-full" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Ai deja un abonament? Verifică din nou
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => signOut()}>
            <LogOut className="h-4 w-4 mr-2" />
            Deconectare
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
