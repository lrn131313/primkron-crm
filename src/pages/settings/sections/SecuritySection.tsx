import type { Factor } from '@supabase/supabase-js';
import {
  Activity,
  Clock,
  Key,
  LogIn,
  LogOut,
  Monitor,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MfaEnrollDialog } from '@/components/auth/MfaEnrollDialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMfa } from '@/hooks/useMfa';
import { useResetPassword } from '@/hooks/useProfile';
import { useLoginHistory, useSessions } from '@/hooks/useSecurityData';
import { safeFormatDate } from '@/lib/utils';

interface GeoInfo {
  city: string;
  region: string;
  country: string;
}

const geoCache = new Map<string, GeoInfo | null>();

function useIpGeo(ips: string[]) {
  const [geo, setGeo] = useState<Map<string, GeoInfo>>(new Map());

  useEffect(() => {
    const uniqueIps = [...new Set(ips.filter(Boolean))];
    if (uniqueIps.length === 0) return;

    let cancelled = false;

    const resolve = async () => {
      const results = new Map<string, GeoInfo>();

      await Promise.allSettled(
        uniqueIps.map(async (ip) => {
          if (ip.startsWith('127.') || ip.startsWith('10.') || ip === 'unknown') return;

          if (geoCache.has(ip)) {
            const cached = geoCache.get(ip);
            if (cached) results.set(ip, cached);
            return;
          }

          try {
            const res = await fetch(`https://ipapi.co/${ip}/json/`, {
              signal: AbortSignal.timeout(5000),
            });
            if (!res.ok) return;
            const data = await res.json();
            if (data.error) return;
            const info: GeoInfo = {
              city: data.city || '',
              region: data.region || '',
              country: data.country_name || '',
            };
            geoCache.set(ip, info);
            results.set(ip, info);
          } catch {
            geoCache.set(ip, null);
          }
        })
      );

      if (!cancelled) setGeo(results);
    };

    resolve();
    return () => {
      cancelled = true;
    };
  }, [ips.join(',')]);

  return geo;
}

function parseUserAgent(ua: string | null): { device: string; browser: string } {
  if (!ua) return { device: 'Necunoscut', browser: 'Necunoscut' };
  const browser = ua.match(/Chrome|Firefox|Safari|Edge|Opera/i)?.[0] || 'Necunoscut';
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const device = isMobile ? 'Mobil' : 'Desktop';
  return { device, browser };
}

function actionLabel(action: string): { label: string; icon: typeof LogIn } {
  switch (action) {
    case 'login':
      return { label: 'Autentificare', icon: LogIn };
    case 'logout':
      return { label: 'Deconectare', icon: LogOut };
    case 'user_signedup':
      return { label: 'Înregistrare', icon: Shield };
    default:
      return { label: action, icon: Clock };
  }
}

function SecuritySection() {
  const { resetPassword, isLoading: isResettingPassword } = useResetPassword();
  const {
    listFactors,
    challengeAndVerify,
    unenroll,
    signOutGlobal,
    isLoading: mfaLoading,
  } = useMfa();
  const { data: sessions, isLoading: sessionsLoading, error: sessionsError } = useSessions();
  const { data: loginHistory, isLoading: historyLoading, error: historyError } = useLoginHistory();

  const sessionIps = (sessions || []).map((s) => s.ip).filter(Boolean) as string[];
  const ipGeo = useIpGeo(sessionIps);

  const [factors, setFactors] = useState<Factor[]>([]);
  const [factorsLoading, setFactorsLoading] = useState(true);
  const [enrollOpen, setEnrollOpen] = useState(false);

  const fetchFactors = useCallback(async () => {
    setFactorsLoading(true);
    const { data, error } = await listFactors();
    if (error) {
      toast.error('Nu s-au putut încărca factorii 2FA');
      setFactorsLoading(false);
      return;
    }
    setFactors(data?.totp?.filter((f) => f.status === 'verified') || []);
    setFactorsLoading(false);
  }, [listFactors]);

  useEffect(() => {
    fetchFactors();
  }, [fetchFactors]);

  const [unenrollCode, setUnenrollCode] = useState('');
  const [unenrollOpen, setUnenrollOpen] = useState(false);
  const [unenrollError, setUnenrollError] = useState('');

  const handleUnenroll = async () => {
    const factor = factors[0];
    if (!factor || unenrollCode.length !== 6) return;
    setUnenrollError('');

    const { error: verifyError } = await challengeAndVerify(factor.id, unenrollCode);
    if (verifyError) {
      setUnenrollError('Cod incorect. Verifică și încearcă din nou.');
      setUnenrollCode('');
      return;
    }

    const { error } = await unenroll(factor.id);
    if (error) {
      toast.error(error.message || 'Eroare la dezactivarea 2FA');
      return;
    }
    toast.success('2FA dezactivat. Nu uita să ștergi intrarea din aplicația de autentificare.', {
      duration: 8000,
    });
    setUnenrollOpen(false);
    setUnenrollCode('');
    fetchFactors();
  };

  const handleSignOutGlobal = async () => {
    const { error } = await signOutGlobal();
    if (error) {
      toast.error('Eroare la deconectare');
      return;
    }
    window.location.href = '/';
  };

  const hasMfa = factors.length > 0;

  return (
    <div className="space-y-6">
      {/* Change Password */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Key className="h-5 w-5" />
            Schimbă Parola
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Vei primi un email cu un link pentru resetarea parolei.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={resetPassword}
            disabled={isResettingPassword}
          >
            <Key className="h-4 w-4 mr-1.5" />
            {isResettingPassword ? 'Se trimite...' : 'Trimite link de resetare'}
          </Button>
        </CardContent>
      </Card>

      {/* 2FA */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="h-5 w-5" />
            Autentificare în doi pași (2FA)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {factorsLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-9 w-36" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm text-muted-foreground">Status</p>
                {hasMfa ? (
                  <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                    <ShieldCheck className="h-3 w-3 mr-1" />
                    Activ
                  </Badge>
                ) : (
                  <Badge variant="secondary">Inactiv</Badge>
                )}
              </div>

              {hasMfa ? (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={mfaLoading}
                    onClick={() => {
                      setUnenrollOpen(true);
                      setUnenrollCode('');
                      setUnenrollError('');
                    }}
                  >
                    <ShieldOff className="h-4 w-4 mr-1.5" />
                    Dezactivează 2FA
                  </Button>
                  <Dialog open={unenrollOpen} onOpenChange={setUnenrollOpen}>
                    <DialogContent className="sm:max-w-sm">
                      <DialogHeader>
                        <DialogTitle>Dezactivează 2FA</DialogTitle>
                        <DialogDescription>
                          Introdu codul din aplicația de autentificare pentru a confirma
                          dezactivarea.
                        </DialogDescription>
                      </DialogHeader>
                      <div className="space-y-3">
                        <Input
                          value={unenrollCode}
                          onChange={(e) => {
                            setUnenrollCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                            setUnenrollError('');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && unenrollCode.length === 6) handleUnenroll();
                          }}
                          placeholder="000000"
                          className="text-center text-2xl font-mono tracking-[0.5em]"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                        />
                        {unenrollError && (
                          <p className="text-sm text-destructive">{unenrollError}</p>
                        )}
                      </div>
                      <DialogFooter>
                        <Button
                          variant="destructive"
                          size="sm"
                          className="h-8 w-full"
                          onClick={handleUnenroll}
                          disabled={unenrollCode.length !== 6 || mfaLoading}
                        >
                          Confirmă dezactivarea
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => setEnrollOpen(true)}
                >
                  <Smartphone className="h-4 w-4 mr-1.5" />
                  Activează 2FA
                </Button>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <MfaEnrollDialog open={enrollOpen} onOpenChange={setEnrollOpen} onSuccess={fetchFactors} />

      {/* Account Activity (sessions + login history) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="h-5 w-5" />
            Activitate cont
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="sessions" className="space-y-4">
            <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-flex">
              <TabsTrigger value="sessions" className="gap-1.5">
                <Monitor className="h-3.5 w-3.5" />
                Sesiuni active
              </TabsTrigger>
              <TabsTrigger value="history" className="gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Istoric autentificări
              </TabsTrigger>
            </TabsList>

            <TabsContent value="sessions" className="m-0">
              {sessionsLoading ? (
                <div className="space-y-3">
                  {[1, 2].map((i) => (
                    <Skeleton key={i} className="h-14 w-full" />
                  ))}
                </div>
              ) : sessionsError ? (
                <p className="text-sm text-destructive py-4">Eroare la încărcarea sesiunilor.</p>
              ) : !sessions?.length ? (
                <p className="text-sm text-muted-foreground py-4">Nicio sesiune activă.</p>
              ) : (
                <div className="divide-y max-h-[340px] overflow-y-auto">
                  {sessions.map((session) => {
                    const { device, browser } = parseUserAgent(session.user_agent);
                    const isCurrent = session.is_current;
                    return (
                      <div
                        key={session.session_id}
                        className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <Monitor className="h-5 w-5 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">
                              {browser} — {device}
                            </span>
                            {isCurrent && (
                              <Badge variant="outline" className="text-xs">
                                Sesiunea curentă
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                            {session.ip && (
                              <>
                                <span>{session.ip}</span>
                                {ipGeo.get(session.ip) && (
                                  <>
                                    <span>·</span>
                                    <span>
                                      {[ipGeo.get(session.ip)!.city, ipGeo.get(session.ip)!.country]
                                        .filter(Boolean)
                                        .join(', ')}
                                    </span>
                                  </>
                                )}
                              </>
                            )}
                            <span>·</span>
                            <span>{safeFormatDate(session.updated_at, 'dd MMM yyyy, HH:mm')}</span>
                            {session.aal === 'aal2' && (
                              <>
                                <span>·</span>
                                <span className="text-emerald-600 dark:text-emerald-400">2FA</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="history" className="m-0">
              {historyLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : historyError ? (
                <p className="text-sm text-destructive py-4">Eroare la încărcarea istoricului.</p>
              ) : !loginHistory?.length ? (
                <p className="text-sm text-muted-foreground py-4">Niciun eveniment înregistrat.</p>
              ) : (
                <div className="divide-y">
                  {loginHistory.slice(0, 15).map((entry) => {
                    const { label, icon: Icon } = actionLabel(entry.action);
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                        <div className="flex-1 min-w-0">
                          <span className="text-sm">{label}</span>
                          {entry.provider && (
                            <span className="text-xs text-muted-foreground ml-1.5">
                              ({entry.provider})
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground text-right shrink-0">
                          <div>{safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}</div>
                          {entry.ip_address && (
                            <div className="text-muted-foreground/60">{entry.ip_address}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Logout all devices */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <LogOut className="h-5 w-5" />
            Deconectare globală
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Deconectează-te de pe toate dispozitivele conectate la acest cont.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="h-8" disabled={mfaLoading}>
                <LogOut className="h-4 w-4 mr-1.5" />
                Deconectare de pe toate dispozitivele
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Deconectare globală?</AlertDialogTitle>
                <AlertDialogDescription>
                  Vei fi deconectat de pe toate dispozitivele, inclusiv acesta. Va trebui să te
                  autentifici din nou.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="h-8">Anulează</AlertDialogCancel>
                <AlertDialogAction className="h-8" onClick={handleSignOutGlobal}>
                  Deconectează toate
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}

export default SecuritySection;
