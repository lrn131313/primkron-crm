import { AlertTriangle, ExternalLink, LogOut, RefreshCw } from 'lucide-react';
import logo from '@/assets/logos/logo-primkron.png';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { LINK_PRETURI } from '@/lib/marketingLinks';

interface SubscriptionExpiredPageProps {
  planName: string | null;
  role: string | null;
  onRefresh: () => void;
}

export function SubscriptionExpiredPage({
  planName,
  role,
  onRefresh,
}: SubscriptionExpiredPageProps) {
  const { signOut } = useAuth();
  const isOwner = role === 'owner';

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Primkron" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
            <AlertTriangle className="h-8 w-8 text-red-600" />
          </div>
          <CardTitle className="text-xl">Abonamentul a expirat</CardTitle>
          <CardDescription className="text-base">
            {isOwner
              ? 'Abonamentul dealership-ului tău a expirat. Reînnoiește pentru a continua.'
              : 'Contactează administratorul dealership-ului pentru a reînnoi abonamentul.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isOwner && (
            <>
              <Button className="w-full" asChild>
                <a href={LINK_PRETURI} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4 mr-2" />
                  {planName ? `Reînnoiește planul ${planName}` : 'Vezi planurile'}
                </a>
              </Button>
              <p className="text-xs text-center text-muted-foreground">
                Datele tale sunt păstrate 90 de zile de la expirare.
              </p>
            </>
          )}
          <Button variant="outline" className="w-full" onClick={onRefresh}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Verifică din nou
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
