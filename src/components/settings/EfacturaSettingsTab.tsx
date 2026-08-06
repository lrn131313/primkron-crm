import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Key,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  useDisconnectAnaf,
  useRefreshAnafToken,
  useSaveSpvToken,
  useSetSpvTestMode,
  useSpvSettings,
  useTestAnafConnection,
} from '@/hooks/useEfactura';
import { supabase } from '@/integrations/supabase/client';

export function EfacturaSettingsTab() {
  const { data: spvSettings, isLoading } = useSpvSettings();
  const saveToken = useSaveSpvToken();
  const disconnectAnaf = useDisconnectAnaf();
  const refreshToken = useRefreshAnafToken();
  const testConnection = useTestAnafConnection();
  const schimbaMediu = useSetSpvTestMode();

  const [token, setToken] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);

  /* Nu mai există câmpuri de Client ID / Client Secret: sunt ale platformei.
   * Un dealer care chiar vrea aplicaţia lui poate primi valorile pe rândul din
   * `dealership_settings` / `dealership_spv_credentials` — portiţă la nivel de
   * bază, intenţionat neexpusă în interfaţă. */

  // Check for OAuth callback result in URL hash
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('oauth=success')) {
      toast.success('Autentificare ANAF reușită! Token-ul a fost salvat.');
      window.history.replaceState(null, '', '/setari/integrari');
    } else if (hash.includes('oauth=error')) {
      const params = new URLSearchParams(hash.split('?')[1] || '');
      const message = params.get('message') || 'Eroare la autentificarea cu ANAF';
      toast.error(decodeURIComponent(message), { duration: 8000 });
      window.history.replaceState(null, '', '/setari/integrari');
    }
  }, []);

  const isConnected =
    !!spvSettings?.are_token &&
    !!spvSettings.spv_token_expires_at &&
    new Date(spvSettings.spv_token_expires_at) > new Date();

  const isExpired =
    !!spvSettings?.spv_token_expires_at && new Date(spvSettings.spv_token_expires_at) <= new Date();

  const isOAuth2 = spvSettings?.anaf_token_type === 'oauth2';

  /**
   * Câte zile mai are dreptul de reînnoire.
   *
   * ANAF dă două chei: una de zi cu zi (90 de zile, se reînnoiește singură) și
   * una CU CARE se reînnoiește (365 de zile, pe care n-o poate reînnoi nimeni
   * în locul omului). Când se termină a doua, trimiterea se oprește — și nu dă
   * niciun semn până la prima factură.
   *
   * Ca inspecția tehnică: mașina merge perfect până în ziua în care nu mai ai
   * voie cu ea pe drum.
   *
   * `null` pe legăturile făcute înainte ca data să fie reținută. Atunci nu
   * inventăm o socoteală — nu spunem nimic.
   */
  const zileRamase = (() => {
    if (!spvSettings?.anaf_conectat_la) return null;
    const conectatLa = new Date(spvSettings.anaf_conectat_la);
    if (Number.isNaN(conectatLa.getTime())) return null;
    const expira = new Date(conectatLa);
    expira.setDate(expira.getDate() + 365);
    return Math.ceil((expira.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  })();
  const trebuieReconectat = zileRamase !== null && zileRamase <= 30;

  const handleSaveToken = () => {
    if (!token.trim()) {
      toast.error('Introdu un token valid');
      return;
    }
    // Mediul se comută de pe cardul de conexiune; aici doar se păstrează.
    saveToken.mutate({ token: token.trim(), testMode: spvSettings?.spv_test_mode ?? true });
    setToken('');
  };

  /**
   * Conectarea nu mai cere dealerului niciun secret.
   *
   * Client ID-ul și Client Secret-ul sunt ale PLATFORMEI, o singură pereche
   * pentru toți clienții. Nu e alegerea noastră de arhitectură — procedura
   * oficială ANAF o impune ca regulă de securitate: „este fundamental ca
   * dezvoltatorul software să fie identificat unic printr-un client id și nu
   * utilizatorii […] Utilizatorii înregistrați în SPV nu trebuie să își creeze
   * cont prin intermediul acestei aplicații".
   *
   * Ce deosebește dealerii între ei e CERTIFICATUL cu care se autentifică la
   * ANAF: tokenul se emite pe serialul lui. Client id-ul spune „cine a scris
   * programul", certificatul spune „cine e firma".
   */
  const handleConnectOAuth = async () => {
    setIsConnecting(true);

    try {
      const { data, error } = await supabase.functions.invoke('anaf-oauth-init', {
        body: {},
      });

      if (error || data?.error) {
        toast.error(data?.error || 'Eroare la inițializarea OAuth');
        setIsConnecting(false);
        return;
      }

      // Redirect to ANAF OAuth (user will authenticate with digital certificate)
      window.location.href = data.authorizeUrl;
    } catch {
      toast.error('Eroare la conectarea cu ANAF');
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    disconnectAnaf.mutate();
  };

  const handleRefreshToken = () => {
    refreshToken.mutate();
  };

  const handleTestConnection = () => {
    testConnection.mutate();
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-64" />
            <Skeleton className="h-4 w-96" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-32" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status Card */}
      <Card>
        <CardHeader className="shrink-0 pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Integrare e-Factura ANAF
          </CardTitle>
          <CardDescription>
            Conectează-te la Sistemul Privat Virtual (SPV) ANAF pentru a trimite facturi electronice
            direct din aplicație.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Status conexiune:</span>
            {isConnected ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                Conectat{isOAuth2 ? ' (OAuth2)' : ' (Manual)'}
              </Badge>
            ) : isExpired ? (
              <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
                <AlertCircle className="h-3.5 w-3.5 mr-1" />
                Token expirat
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                <AlertCircle className="h-3.5 w-3.5 mr-1" />
                Neconectat
              </Badge>
            )}
            {spvSettings?.spv_test_mode && (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                Mediu de probă
              </Badge>
            )}
          </div>

          {trebuieReconectat && (
            <div className="mt-3 rounded-md border border-orange-200 bg-orange-50 p-3">
              <p className="text-sm font-medium text-orange-900">
                {zileRamase !== null && zileRamase > 0
                  ? `Mai ai ${zileRamase} ${zileRamase === 1 ? 'zi' : 'zile'} până când legătura cu ANAF expiră.`
                  : 'Legătura cu ANAF a expirat.'}
              </p>
              <p className="text-sm text-orange-800 mt-1">
                Dreptul de reînnoire automată ține un an. Pregătește certificatul digital și apasă
                „Deconectare", apoi „Conectează" din nou. Durează două minute și se face o singură
                dată pe an — dar dacă îl lași să treacă, facturile nu mai pleacă.
              </p>
            </div>
          )}

          {/* Comutatorul de mediu stă AICI, pe cardul de conexiune, nu jos la
              tokenul manual: altfel un dealer conectat cu certificatul n-are de
              unde să-l apese şi rămâne pe probă pentru totdeauna. */}
          <div className="mt-3 flex items-start gap-3 rounded-md border bg-muted/50 p-3">
            <Switch
              id="spv-mediu"
              checked={!spvSettings?.spv_test_mode}
              onCheckedChange={(real) => schimbaMediu.mutate(!real)}
              disabled={schimbaMediu.isPending}
            />
            <div className="space-y-0.5">
              <Label htmlFor="spv-mediu" className="cursor-pointer">
                Trimite facturi la ANAF pe bune
              </Label>
              <p className="text-xs text-muted-foreground">
                {spvSettings?.spv_test_mode
                  ? 'Acum ești pe mediul de probă: facturile pleacă, dar NU ajung la Fisc. Bun pentru primele teste.'
                  : 'Ești pe mediul real. Tot ce trimiți de aici înainte are valoare oficială.'}
              </p>
            </div>
          </div>

          {spvSettings?.spv_token_expires_at && (
            <p className="text-sm text-muted-foreground mt-2">
              Valid până la:{' '}
              <span className="font-medium">
                {new Date(spvSettings.spv_token_expires_at).toLocaleDateString('ro-RO', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          )}

          {spvSettings?.spv_token_saved_at && (
            <p className="text-xs text-muted-foreground mt-1">
              Salvat pe:{' '}
              {new Date(spvSettings.spv_token_saved_at).toLocaleDateString('ro-RO', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          )}

          <div className="mt-3 flex gap-2 flex-wrap">
            {isConnected && (
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={handleTestConnection}
                disabled={testConnection.isPending}
              >
                {testConnection.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Wifi className="h-4 w-4 mr-1.5" />
                )}
                Testează conexiunea
              </Button>
            )}
            {isOAuth2 && spvSettings?.are_refresh_token && (isExpired || isConnected) && (
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={handleRefreshToken}
                disabled={refreshToken.isPending}
              >
                {refreshToken.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4 mr-1.5" />
                )}
                Reînnoiește token
              </Button>
            )}
            {(isConnected || isExpired) && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDisconnect}
                disabled={disconnectAnaf.isPending}
                className="h-8 text-red-600 hover:text-red-700 hover:bg-red-50"
              >
                {disconnectAnaf.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4 mr-1.5" />
                )}
                Deconectare
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* OAuth2 Connect Card — only show when not connected */}
      {!isConnected && !isExpired && (
        <Card>
          <CardHeader className="shrink-0 pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Key className="h-5 w-5" />
              Conectare automată (OAuth2)
            </CardTitle>
            <CardDescription>
              Te conectezi o singură dată, cu certificatul digital al firmei. După aceea legătura se
              reînnoiește singură.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border bg-muted/50 p-3">
              <p className="text-sm font-medium mb-2">Înainte să apeși, verifică:</p>
              <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
                <li>
                  <span className="font-medium text-foreground">Certificatul digital</span> e
                  disponibil pe calculatorul ăsta — stick USB introdus, sau aplicația de certificat
                  în cloud pornită.
                </li>
                <li>
                  Folosești <span className="font-medium text-foreground">Chrome sau Edge</span>.
                  ANAF nu suportă Firefox.
                </li>
                <li>
                  <span className="font-medium text-foreground">CUI-ul firmei</span> e corect în
                  Setări → Firmă. ANAF trimite facturile pe CUI, nu pe denumire.
                </li>
              </ul>
            </div>

            <Button size="sm" className="h-8" onClick={handleConnectOAuth} disabled={isConnecting}>
              {isConnecting ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <ExternalLink className="h-4 w-4 mr-1.5" />
              )}
              {isConnecting ? 'Se conectează...' : 'Conectează'}
            </Button>
            <p className="text-xs text-muted-foreground mt-2">
              Vei fi dus pe site-ul ANAF, unde îți alegi certificatul și introduci PIN-ul.
              Certificatul rămâne la tine — nu trece prin aplicație și nu îl păstrăm.
            </p>
          </CardContent>
        </Card>
      )}

      <Separator />

      {/* Manual Token Input Card */}
      <Card>
        <CardHeader className="shrink-0 pb-3">
          <CardTitle className="text-base">
            {isConnected ? 'Actualizare Token SPV (manual)' : 'Token SPV manual'}
          </CardTitle>
          <CardDescription>
            Alternativ, poți introduce manual tokenul OAuth2 din{' '}
            <a
              href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/spv"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2"
            >
              portalul SPV ANAF
            </a>
            . Tokenul este valid 90 de zile de la salvare.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Show saved token state or input */}
          {isConnected && !token ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Token SPV</Label>
                <div className="flex items-center gap-2 rounded-md border bg-muted/50 px-3 py-2">
                  <span className="font-mono text-sm text-muted-foreground tracking-wider">
                    {'•'.repeat(20)}
                  </span>
                  <Badge
                    variant="outline"
                    className="ml-auto bg-green-50 text-green-700 border-green-200 text-xs"
                  >
                    Salvat
                  </Badge>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Introdu un token nou mai jos pentru a-l înlocui pe cel existent.
              </p>
            </div>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="spv-token">{isConnected ? 'Token nou' : 'Token SPV'}</Label>
            <Input
              id="spv-token"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Lipește tokenul OAuth2 de la ANAF..."
              className="h-8 font-mono text-sm"
            />
          </div>

          <Button
            size="sm"
            className="h-8"
            onClick={handleSaveToken}
            disabled={!token.trim() || saveToken.isPending}
          >
            {saveToken.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Wifi className="h-4 w-4 mr-1.5" />
            )}
            {/* NU „Conectează": ăla e butonul OAuth de mai sus. Două butoane cu
                acelaşi nume, pe două căi diferite, trimit omul pe calea greşită
                — iar asta e tocmai calea pe care NU vrem să meargă. */}
            {saveToken.isPending
              ? 'Se verifică...'
              : isConnected
                ? 'Actualizează token'
                : 'Salvează token'}
          </Button>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card>
        <CardHeader className="shrink-0 pb-3">
          <CardTitle className="text-base">Cum funcționează</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">Conectare cu certificat (recomandat)</p>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-muted-foreground">
                <li>Apasă „Conectează" — te ducem pe site-ul ANAF</li>
                <li>Îți alegi certificatul digital și introduci PIN-ul</li>
                <li>Revii aici, conectat. Legătura se reînnoiește singură</li>
              </ol>
              <p className="text-sm text-muted-foreground mt-2">
                Certificatul e nevoie doar acum. După aceea îl poți pune deoparte — revii la el o
                dată pe an, sau dacă îți reînnoiești certificatul.
              </p>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Token manual (doar dacă prima nu merge)</p>
              <p className="text-sm text-muted-foreground">
                Generezi tokenul din portalul ANAF și îl lipești mai sus.{' '}
                <span className="font-medium text-foreground">
                  Tokenul expiră în 90 de zile și nu se poate reînnoi singur
                </span>{' '}
                — refaci toată operațiunea de patru ori pe an. Folosește-o doar ca soluție
                temporară.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
