import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Save,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useSaveSpvToken, useSpvSettings } from '@/hooks/useEfactura';

export function EfacturaSettingsTab() {
  const { data: spvSettings, isLoading } = useSpvSettings();
  const saveToken = useSaveSpvToken();

  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [testMode, setTestMode] = useState(true);

  const isConnected =
    !!spvSettings?.spv_token &&
    !!spvSettings.spv_token_expires_at &&
    new Date(spvSettings.spv_token_expires_at) > new Date();

  const isExpired =
    !!spvSettings?.spv_token_expires_at && new Date(spvSettings.spv_token_expires_at) <= new Date();

  const handleSaveToken = () => {
    if (!token.trim()) {
      toast.error('Introdu un token valid');
      return;
    }
    saveToken.mutate({ token: token.trim(), testMode });
    setToken('');
    setShowToken(false);
  };

  const handleTestConnection = () => {
    // Placeholder - will be implemented with Edge Function proxy
    toast.info(
      'Testarea conexiunii necesită un proxy server (Edge Function). Funcționalitate în dezvoltare.'
    );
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
            direct din aplicație. Tokenul OAuth2 se obține din portalul SPV ANAF și este valid 90 de
            zile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">Status conexiune:</span>
            {isConnected ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                Conectat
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

          {isConnected && (
            <div className="mt-3">
              <Button variant="outline" size="sm" onClick={handleTestConnection}>
                <Wifi className="h-4 w-4 mr-1.5" />
                Testează conexiunea
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Token Input Card */}
      <Card>
        <CardHeader className="shrink-0 pb-3">
          <CardTitle className="text-base">
            {isConnected ? 'Actualizare Token SPV' : 'Configurare Token SPV'}
          </CardTitle>
          <CardDescription>
            Obține tokenul OAuth2 din{' '}
            <a
              href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/spv"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2"
            >
              portalul SPV ANAF
            </a>
            , apoi introdu-l mai jos. Tokenul este valid 90 de zile de la salvare.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="spv-token">Token SPV</Label>
            <div className="relative">
              <Input
                id="spv-token"
                type={showToken ? 'text' : 'password'}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Lipește tokenul OAuth2 de la ANAF..."
                className="pr-10 font-mono text-sm"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                onClick={() => setShowToken(!showToken)}
              >
                {showToken ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </Button>
            </div>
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
              <Save className="h-4 w-4 mr-1.5" />
            )}
            Salvează token
          </Button>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card>
        <CardHeader className="shrink-0 pb-3">
          <CardTitle className="text-base">Cum funcționează</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="list-decimal list-inside space-y-2 text-sm text-muted-foreground">
            <li>
              Accesează{' '}
              <a
                href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/spv"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                portalul SPV ANAF
              </a>{' '}
              și autentifică-te cu certificatul digital
            </li>
            <li>Generează un token OAuth2 din secțiunea API</li>
            <li>Copiază tokenul și lipește-l în câmpul de mai sus</li>
            <li>
              Din pagina de facturi, folosește butonul &quot;Generare XML&quot; pentru a descărca
              fișierul e-Factura
            </li>
            <li>
              Încarcă fișierul XML în SPV sau (când proxy-ul va fi activ) trimite-l direct din
              aplicație
            </li>
          </ol>

          <div className="mt-4 p-3 bg-muted/50 rounded-md">
            <p className="text-xs text-muted-foreground">
              <strong>Notă:</strong> Trimiterea directă către ANAF necesită un proxy server
              (Supabase Edge Function) care va fi disponibil într-o actualizare viitoare. Până
              atunci, poți genera XML-ul și îl poți încărca manual în SPV.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
