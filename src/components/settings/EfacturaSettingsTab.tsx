import { AlertCircle, CheckCircle2, ChevronDown, Loader2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

/**
 * Ecranul prin care un dealer îşi leagă firma de ANAF.
 *
 * ## Cui îi vorbeşte
 *
 * Unui patron de dealer auto, nu unui programator. El nu ştie ce e „OAuth2",
 * „SPV" sau „token" şi nu are de ce să afle. Ştie ce e stick-ul de la bancă,
 * ştie ce e un PIN, şi vrea să afle un singur lucru: **ce am de făcut acum?**
 *
 * De asta ecranul răspunde la trei întrebări, în ordinea în care şi le pune:
 *   1. Merge sau nu merge?
 *   2. Dacă nu merge, de ce am nevoie?
 *   3. Pe ce apăs?
 *
 * Tot restul — datele de expirare, felul legăturii, codul luat de mână — e fie
 * ascuns, fie spus în cuvinte de om.
 *
 * 🟥 Calea cu codul scris de mână stă îndoită sub „Nu a mers?", nu la vedere.
 * Când două drumuri arată la fel de bune, omul îl alege pe cel mai scurt — iar
 * ăla e tocmai cel prost: codul ţine 90 de zile şi nu se reînnoieşte singur,
 * deci l-ar pune de patru ori pe an, iar între timp facturile stau.
 */
export function EfacturaSettingsTab() {
  const { data: spvSettings, isLoading } = useSpvSettings();
  const saveToken = useSaveSpvToken();
  const disconnectAnaf = useDisconnectAnaf();
  const refreshToken = useRefreshAnafToken();
  const testConnection = useTestAnafConnection();
  const schimbaMediu = useSetSpvTestMode();

  const [token, setToken] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [ajutorDeschis, setAjutorDeschis] = useState(false);

  /* Nu există câmpuri de Client ID / Client Secret: sunt ale platformei, una
   * singură pentru toţi clienţii. Procedura ANAF o cere explicit — dealerul se
   * deosebeşte prin CERTIFICAT, nu prin aplicaţie. */

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes('oauth=success')) {
      toast.success('Gata. Firma ta e conectată la ANAF.');
      window.history.replaceState(null, '', '/setari/integrari');
    } else if (hash.includes('oauth=error')) {
      const params = new URLSearchParams(hash.split('?')[1] || '');
      const message = params.get('message') || 'Conectarea nu a reușit.';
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

  /**
   * Câte zile mai are dreptul de reînnoire.
   *
   * ANAF dă două chei: una de zi cu zi (90 de zile, se reînnoieşte singură) şi
   * una CU CARE se reînnoieşte (365 de zile, pe care n-o poate reînnoi nimeni
   * în locul omului). Când se termină a doua, trimiterea se opreşte — şi nu dă
   * niciun semn până la prima factură care nu pleacă.
   *
   * Ca inspecţia tehnică: maşina merge perfect până în ziua în care nu mai ai
   * voie cu ea pe drum.
   *
   * `null` pe legăturile făcute înainte ca data să fie reţinută. Atunci nu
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

  /* O singură dată, cea în care omul chiar a stat cu stick-ul în mână. Două
     date una sub alta („valid până la" + „salvat pe") îl pun să aleagă pe care
     s-o creadă, fără să câştige nimic. */
  const dataConectarii = spvSettings?.anaf_conectat_la ?? spvSettings?.spv_token_saved_at ?? null;
  const conectatLaText = dataConectarii
    ? new Date(dataConectarii).toLocaleDateString('ro-RO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const handleSaveToken = () => {
    if (!token.trim()) {
      toast.error('Lipsește codul.');
      return;
    }
    saveToken.mutate({ token: token.trim(), testMode: spvSettings?.spv_test_mode ?? true });
    setToken('');
  };

  const handleConnectOAuth = async () => {
    setIsConnecting(true);
    try {
      const { data, error } = await supabase.functions.invoke('anaf-oauth-init', { body: {} });

      if (error || data?.error) {
        toast.error(data?.error || 'Nu am putut porni conectarea. Încearcă din nou.');
        setIsConnecting(false);
        return;
      }

      window.location.href = data.authorizeUrl;
    } catch {
      toast.error('Nu am putut porni conectarea. Încearcă din nou.');
      setIsConnecting(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-6 w-64" />
          <Skeleton className="h-4 w-96" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-8 w-40" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            e-Factura ANAF
          </CardTitle>
          <CardDescription>
            {isConnected
              ? 'Facturile pleacă direct de aici, fără să mai intri pe portalul ANAF.'
              : 'Leagă firma o singură dată și facturile pleacă singure la ANAF.'}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isConnected ? (
            <>
              <div className="flex items-start gap-2.5 rounded-md border border-green-200 bg-green-50 p-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600 mt-px" />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-green-900">Firma ta e conectată.</p>
                  <p className="text-sm text-green-800">
                    Nu mai ai nimic de făcut. Stick-ul îl poți pune deoparte
                    {conectatLaText ? `, l-ai folosit pe ${conectatLaText}.` : '.'}
                  </p>
                </div>
              </div>

              {/* Comutatorul de mediu apare DOAR când e conectat. Înainte n-ai ce
                  trimite, deci ar fi o întrebare fără rost pusă la un om care
                  încearcă să se conecteze. */}
              <div className="flex items-start gap-3 rounded-md border bg-muted/50 p-3">
                <Switch
                  id="spv-mediu"
                  checked={!spvSettings?.spv_test_mode}
                  onCheckedChange={(real) => schimbaMediu.mutate(!real)}
                  disabled={schimbaMediu.isPending}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="spv-mediu" className="cursor-pointer">
                    Trimite facturile pe bune
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {spvSettings?.spv_test_mode
                      ? 'Acum ești pe probă: facturile pleacă, dar ANAF nu le înregistrează. Bun cât te obișnuiești.'
                      : 'Tot ce trimiți de acum are valoare oficială.'}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <>
              {isExpired && (
                <div className="flex items-start gap-2.5 rounded-md border border-orange-200 bg-orange-50 p-3">
                  <AlertCircle className="h-5 w-5 shrink-0 text-orange-600 mt-px" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-orange-900">
                      Legătura cu ANAF s-a încheiat.
                    </p>
                    <p className="text-sm text-orange-800">
                      Facturile nu mai pleacă. Scoate stick-ul din sertar și conectează firma din
                      nou.
                    </p>
                  </div>
                </div>
              )}

              <div className="rounded-md border bg-muted/50 p-3">
                <p className="text-sm font-medium mb-2">Îți trebuie:</p>
                <ul className="space-y-1.5 text-sm text-muted-foreground">
                  <li className="flex gap-2">
                    <span className="text-foreground">1.</span>
                    <span>
                      <span className="font-medium text-foreground">
                        Stick-ul cu semnătura electronică
                      </span>{' '}
                      a firmei, băgat în calculator. Dacă semnătura ta e în cloud, pornește
                      aplicația ei.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-foreground">2.</span>
                    <span>
                      <span className="font-medium text-foreground">Chrome sau Edge.</span> Pe
                      Firefox nu merge, e o limitare a ANAF.
                    </span>
                  </li>
                  <li className="flex gap-2">
                    <span className="text-foreground">3.</span>
                    <span>
                      <span className="font-medium text-foreground">CUI-ul firmei</span> completat
                      corect la Setări → Firmă. ANAF lucrează pe CUI, nu pe denumire.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="space-y-2">
                <Button
                  size="sm"
                  className="h-8"
                  onClick={handleConnectOAuth}
                  disabled={isConnecting}
                >
                  {isConnecting && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  {isConnecting
                    ? 'Se deschide ANAF…'
                    : isExpired
                      ? 'Conectează din nou'
                      : 'Conectează firma'}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Te ducem pe pagina ANAF. Îți alegi semnătura, pui PIN-ul și te întorci aici.
                  Semnătura rămâne la tine, nu trece prin aplicație.
                </p>
              </div>
            </>
          )}

          {trebuieReconectat && isConnected && (
            <div className="flex items-start gap-2.5 rounded-md border border-orange-200 bg-orange-50 p-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-orange-600 mt-px" />
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-orange-900">
                  {zileRamase !== null && zileRamase > 0
                    ? `Mai ai ${zileRamase} ${zileRamase === 1 ? 'zi' : 'zile'}.`
                    : 'Legătura a expirat.'}
                </p>
                <p className="text-sm text-orange-800">
                  Legătura ține un an, apoi se reface cu stick-ul. Durează două minute. Dacă o lași
                  să treacă, facturile nu mai pleacă și afli abia la prima care nu ajunge.
                </p>
              </div>
            </div>
          )}

          {(isConnected || isExpired) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {isConnected && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => testConnection.mutate()}
                  disabled={testConnection.isPending}
                >
                  {testConnection.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  Verifică legătura
                </Button>
              )}
              {spvSettings?.are_refresh_token && isExpired && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => refreshToken.mutate()}
                  disabled={refreshToken.isPending}
                >
                  {refreshToken.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                  Reia legătura
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                onClick={() => disconnectAnaf.mutate()}
                disabled={disconnectAnaf.isPending}
              >
                {disconnectAnaf.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                Deconectează
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Calea de rezervă. Îndoită, nu ascunsă: cine chiar are nevoie o
          găseşte, dar nu se aşază în drumul celui care n-are. */}
      <Collapsible open={ajutorDeschis} onOpenChange={setAjutorDeschis}>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 text-muted-foreground -ml-2">
            <ChevronDown
              className={`h-4 w-4 mr-1.5 transition-transform ${ajutorDeschis ? 'rotate-180' : ''}`}
            />
            Nu a mers conectarea?
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="mt-2">
            <CardContent className="pt-4 space-y-3">
              <p className="text-sm text-muted-foreground">
                Dacă stick-ul nu e recunoscut, poți intra pe{' '}
                <a
                  href="https://www.anaf.ro/anaf/internet/ANAF/servicii_online/spv"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline underline-offset-2"
                >
                  portalul ANAF
                </a>
                , să iei de acolo un cod de acces și să-l lipești aici.
              </p>
              <p className="text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  E o soluție de moment, nu una bună.
                </span>{' '}
                Codul ține 90 de zile și nu se reînnoiește singur, deci ar trebui să-l iei din nou
                de patru ori pe an. Sună-ne, e mai simplu să rezolvăm stick-ul.
              </p>

              <div className="space-y-2">
                <Label htmlFor="spv-token" className="text-sm">
                  Cod de acces de la ANAF
                </Label>
                <Input
                  id="spv-token"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Lipește codul aici"
                  className="h-8 font-mono text-sm"
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={handleSaveToken}
                disabled={!token.trim() || saveToken.isPending}
              >
                {saveToken.isPending && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />}
                {saveToken.isPending ? 'Se verifică…' : 'Salvează codul'}
              </Button>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
