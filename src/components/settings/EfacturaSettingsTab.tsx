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
  useSaveAnafCredentials,
  useSaveSpvToken,
  useSpvSettings,
  useTestAnafConnection,
} from '@/hooks/useEfactura';
import { supabase } from '@/integrations/supabase/client';

export function EfacturaSettingsTab() {
  const { data: spvSettings, isLoading } = useSpvSettings();
  const saveToken = useSaveSpvToken();
  const saveCredentials = useSaveAnafCredentials();
  const disconnectAnaf = useDisconnectAnaf();
  const refreshToken = useRefreshAnafToken();
  const testConnection = useTestAnafConnection();

  const [token, setToken] = useState('');
  const [testMode, setTestMode] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);

  // OAuth2 credential fields
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');

  // Check for OAuth callback result in URL hash
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('oauth=success')) {
      toast.success('Autentificare ANAF reușită! Token-ul a fost salvat.');
      window.history.replaceState(null, '', '/settings#efactura');
    } else if (hash.includes('oauth=error')) {
      const params = new URLSearchParams(hash.split('?')[1] || '');
      const message = params.get('message') || 'Eroare la autentificarea cu ANAF';
      toast.error(decodeURIComponent(message));
      // Clear invalid credentials on OAuth error
      disconnectAnaf.mutate();
      window.history.replaceState(null, '', '/settings#efactura');
    }
  }, []);

  // Cleanup: if credentials exist but no token, OAuth never completed successfully
  // This handles the rare case where credentials were saved but redirect failed
  useEffect(() => {
    if (!isLoading && spvSettings) {
      const hasCredentials = !!spvSettings.anaf_client_id && !!spvSettings.anaf_client_secret;
      const hasToken = !!spvSettings.spv_token;
      const hash = window.location.hash;
      if (hasCredentials && !hasToken && !hash.includes('oauth=success')) {
        disconnectAnaf.mutate();
      }
    }
  }, [isLoading, spvSettings?.anaf_client_id, spvSettings?.spv_token]);

  const isConnected =
    !!spvSettings?.spv_token &&
    !!spvSettings.spv_token_expires_at &&
    new Date(spvSettings.spv_token_expires_at) > new Date();

  const isExpired =
    !!spvSettings?.spv_token_expires_at && new Date(spvSettings.spv_token_expires_at) <= new Date();

  const isOAuth2 = spvSettings?.anaf_token_type === 'oauth2';

  const handleSaveToken = () => {
    if (!token.trim()) {
      toast.error('Introdu un token valid');
      return;
    }
    saveToken.mutate({ token: token.trim(), testMode });
    setToken('');
  };

  const handleConnectOAuth = async () => {
    const id = clientId.trim();
    const secret = clientSecret.trim();

    if (!id || !secret) {
      toast.error('Completează Client ID și Client Secret');
      return;
    }

    setIsConnecting(true);

    try {
      // Save credentials to DB
      await new Promise<void>((resolve, reject) => {
        saveCredentials.mutate(
          { clientId: id, clientSecret: secret },
          { onSuccess: () => resolve(), onError: (err) => reject(err) }
        );
      });

      // Get authorize URL from edge function
      const { data, error } = await supabase.functions.invoke('anaf-oauth-init', {
        body: { clientId: id },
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
            {isOAuth2 && spvSettings?.anaf_refresh_token && (isExpired || isConnected) && (
              <Button
                variant="outline"
                size="sm"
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
                className="text-red-600 hover:text-red-700 hover:bg-red-50"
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
              Introdu credențialele OAuth2 și apasă Conectare. Obții Client ID și Client Secret din{' '}
              <a
                href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/spv"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                portalul SPV ANAF
              </a>
              .
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="anaf-client-id">Client ID</Label>
              <Input
                id="anaf-client-id"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Client ID de la ANAF..."
                className="font-mono text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="anaf-client-secret">Client Secret</Label>
              <Input
                id="anaf-client-secret"
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="Client Secret de la ANAF..."
                className="font-mono text-sm"
              />
            </div>

            <Button
              onClick={handleConnectOAuth}
              disabled={!clientId.trim() || !clientSecret.trim() || isConnecting}
            >
              {isConnecting ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <ExternalLink className="h-4 w-4 mr-1.5" />
              )}
              {isConnecting ? 'Se conectează...' : 'Conectare'}
            </Button>
            <p className="text-xs text-muted-foreground mt-2">
              Vei fi redirecționat către ANAF pentru autentificare cu certificat digital. Dacă
              credențialele nu sunt valide, ANAF va afișa o eroare — revino aici pentru a reîncerca.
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
              className="font-mono text-sm"
            />
          </div>

          <div className="flex items-center gap-3">
            <Switch id="test-mode" checked={testMode} onCheckedChange={setTestMode} />
            <Label htmlFor="test-mode" className="cursor-pointer">
              Mod test (folosește endpoint-ul de test ANAF)
            </Label>
          </div>

          <Button onClick={handleSaveToken} disabled={!token.trim() || saveToken.isPending}>
            {saveToken.isPending ? (
              <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
            ) : (
              <Wifi className="h-4 w-4 mr-1.5" />
            )}
            {saveToken.isPending
              ? 'Se verifică...'
              : isConnected
                ? 'Actualizează token'
                : 'Conectează'}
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
              <p className="text-sm font-medium mb-2">Metoda 1: Conectare automată (recomandat)</p>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-muted-foreground">
                <li>Înregistrează o aplicație OAuth2 în portalul SPV ANAF</li>
                <li>Copiază Client ID și Client Secret în câmpurile de mai sus</li>
                <li>
                  Apasă &quot;Conectare cu ANAF SPV&quot; și autentifică-te cu certificatul digital
                </li>
                <li>Token-ul se salvează automat și poate fi reînnoit din aplicație</li>
              </ol>
            </div>

            <div>
              <p className="text-sm font-medium mb-2">Metoda 2: Token manual</p>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-muted-foreground">
                <li>Accesează portalul SPV ANAF și generează un token OAuth2</li>
                <li>Copiază tokenul și lipește-l în câmpul de mai sus</li>
                <li>Tokenul expiră după 90 de zile și trebuie reînnoit manual</li>
              </ol>
            </div>
          </div>

          <div className="mt-4 p-3 bg-muted/50 rounded-md">
            <p className="text-xs text-muted-foreground">
              <strong>Notă:</strong> Conectarea automată permite reînnoirea token-ului fără a accesa
              portalul ANAF. Metoda manuală necesită re-generarea periodică a token-ului.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
