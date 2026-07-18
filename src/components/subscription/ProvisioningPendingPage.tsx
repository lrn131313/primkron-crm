import { Loader2, LogOut, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

const POLL_MS = 3000;
const MAX_POLLS = 40; // ~2 minute — webhook-ul Stripe aterizează în secunde

/**
 * Self-serve signup gate: the user paid / started a trial on primkron.ro
 * (billing state in app_metadata) but the tenant provisioning (webhook or
 * /activ) hasn't landed the profile row yet. Poll until it does, then refresh
 * the auth context so Index routes into onboarding.
 */
export function ProvisioningPendingPage() {
  const { user, refreshProfile, signOut } = useAuth();
  const [timedOut, setTimedOut] = useState(false);
  const pollsRef = useRef(0);

  useEffect(() => {
    if (!user?.id || timedOut) return;
    const interval = setInterval(async () => {
      pollsRef.current += 1;
      const { data } = await supabase
        .from('profiles')
        .select('id, dealership_id')
        .eq('id', user.id)
        .maybeSingle();
      if (data?.dealership_id) {
        clearInterval(interval);
        await refreshProfile();
        return;
      }
      if (pollsRef.current >= MAX_POLLS) {
        clearInterval(interval);
        setTimedOut(true);
      }
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [user?.id, timedOut, refreshProfile]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Primkron" className="h-12 w-auto mx-auto" />
          <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
          </div>
          <CardTitle className="text-xl">
            {timedOut ? 'Durează mai mult decât de obicei' : 'Îți pregătim contul'}
          </CardTitle>
          <CardDescription className="text-base">
            {timedOut
              ? 'Configurarea contului nu s-a finalizat încă. Reîncearcă în câteva minute sau scrie-ne la contact@primkron.ro.'
              : 'Abonamentul tău este confirmat. Configurăm dealershipul — durează câteva secunde.'}
          </CardDescription>
        </CardHeader>
        {timedOut && (
          <CardContent className="space-y-4">
            <Button className="w-full" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Reîncearcă
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => signOut()}>
              <LogOut className="h-4 w-4 mr-2" />
              Deconectare
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
