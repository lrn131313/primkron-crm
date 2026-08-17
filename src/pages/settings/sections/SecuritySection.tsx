import type { Factor } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Key,
  LogOut,
  Monitor,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MfaEnrollDialog } from '@/components/auth/MfaEnrollDialog';
import { usePoartaCaptcha } from '@/components/auth/poartaCaptcha';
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
import { useAuth } from '@/hooks/useAuth';
import { useMfa } from '@/hooks/useMfa';
import { useResetPassword } from '@/hooks/useProfile';
import { useSessions } from '@/hooks/useSecurityData';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { queryKeys } from '@/lib/queryKeys';
import { safeFormatDate } from '@/lib/utils';

interface GeoInfo {
  city: string;
  region: string;
  country: string;
}

const geoCache = new Map<string, GeoInfo | null>();

function useIpGeo(ips: string[]) {
  const [geo, setGeo] = useState<Map<string, GeoInfo>>(new Map());

  // Content-key: the effect must re-run only when the *set* of IPs changes, not
  // on every render that hands us a fresh array with identical contents. Deriving
  // uniqueIps from this key (rather than `ips` directly) keeps the effect's sole
  // reactive dependency a stable primitive.
  const ipsKey = ips.join(',');
  useEffect(() => {
    const uniqueIps = [...new Set(ipsKey.split(',').filter(Boolean))];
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
  }, [ipsKey]);

  return geo;
}

function parseUserAgent(ua: string | null): { device: string; browser: string } {
  if (!ua) return { device: 'Necunoscut', browser: 'Necunoscut' };
  const browser = ua.match(/Chrome|Firefox|Safari|Edge|Opera/i)?.[0] || 'Necunoscut';
  const isMobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const device = isMobile ? 'Mobil' : 'Desktop';
  return { device, browser };
}

function SecuritySection() {
  const { role } = useAuth();
  const queryClient = useQueryClient();
  const { resetPassword, isLoading: isResettingPassword } = useResetPassword();
  const captcha = usePoartaCaptcha();
  const {
    listFactors,
    challengeAndVerify,
    unenroll,
    signOutGlobal,
    isLoading: mfaLoading,
  } = useMfa();
  const { data: sessions, isLoading: sessionsLoading, error: sessionsError } = useSessions();

  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [deleteAccountConfirm, setDeleteAccountConfirm] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const isOwner = role === 'owner';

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
      aratEroarea(error, 'Eroare la dezactivarea 2FA');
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

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingSessionId(sessionId);
    // SECURITY DEFINER RPC `revoke_my_session` validates ownership server-side.
    const { error } = await supabase.rpc('revoke_my_session', {
      target_session_id: sessionId,
    });
    setRevokingSessionId(null);
    if (error) {
      aratEroarea(error, 'Nu s-a putut termina sesiunea');
      return;
    }
    toast.success('Sesiune terminată');
    queryClient.invalidateQueries({ queryKey: queryKeys.mySessions });
  };

  // Account deletion is NOT self-service: a dealer's request is filed as a
  // support ticket (dedicated 'account_deletion' category) that the Primkron
  // SaaS admins act on from the admin dashboard (Suport). Replaces the old
  // delete_my_dealership RPC (dropped — it was broken, reading a nonexistent
  // profiles.role column).
  const handleRequestDeletion = async () => {
    setDeletingAccount(true);
    const { error } = await supabase.rpc('submit_support_ticket', {
      p_subject: 'Solicitare ștergere cont',
      p_category: 'account_deletion',
      p_message:
        'Proprietarul dealership-ului solicită ștergerea definitivă a contului și a tuturor ' +
        'datelor asociate (clienți, mașini, deal-uri, documente, facturi, membrii echipei, ' +
        'fișiere). Vă rugăm să procesați cererea conform politicii GDPR și să contactați ' +
        'dealerul pentru confirmare.',
      p_attachments: [],
    });
    setDeletingAccount(false);
    if (error) {
      aratEroarea(error, 'Nu s-a putut trimite cererea');
      return;
    }
    setDeleteAccountConfirm('');
    // Surface the request in the owner's own Ajutor → „Cererile mele" list.
    queryClient.invalidateQueries({ queryKey: queryKeys.supportMyTickets });
    toast.success(
      'Cererea de ștergere a fost trimisă echipei Primkron. Vei fi contactat în curând.'
    );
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
          {/* Da, eşti deja autentificat — dar Supabase cere captcha şi aici.
              Vezi `usePoartaCaptcha`. */}
          <div className="mb-4">{captcha.widget}</div>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={async () => {
              await resetPassword(captcha.jeton);
              captcha.reseteaza(); // jetonul e de unică folosinţă
            }}
            disabled={isResettingPassword || !captcha.jeton}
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

      {/* Sesiuni active — single list, replaces the previous Sesiuni / Istoric tab pair */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Monitor className="h-5 w-5" />
            Sesiuni active
          </CardTitle>
        </CardHeader>
        <CardContent>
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
                const geo = session.ip ? ipGeo.get(session.ip) : undefined;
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
                            {geo && (
                              <>
                                <span>·</span>
                                <span>{[geo.city, geo.country].filter(Boolean).join(', ')}</span>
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
                    {!isCurrent && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-destructive hover:text-destructive"
                        disabled={revokingSessionId === session.session_id}
                        onClick={() => handleRevokeSession(session.session_id)}
                      >
                        {revokingSessionId === session.session_id ? '...' : 'Terminate'}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete dealership — owner only. Cascades through every child table. */}
      {isOwner && (
        <Card className="border-destructive/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" />
              Șterge contul
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2.5">
              <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
              <p className="text-sm text-destructive">
                Ștergerea contului este definitivă și se face de către echipa Primkron. Prin butonul
                de mai jos <strong>trimiți o cerere de ștergere</strong> — vei fi contactat pentru
                confirmare, iar datele (clienți, mașini, deal-uri, documente, facturi, membrii
                echipei, fișiere) <strong>nu se șterg automat</strong>. Abonamentul se anulează
                separat din Plan &amp; Facturare.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="h-8" disabled={deletingAccount}>
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Solicită ștergerea contului
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-destructive">
                    Trimite cererea de ștergere?
                  </AlertDialogTitle>
                  <AlertDialogDescription asChild>
                    <div className="space-y-3 text-sm">
                      <p>
                        Vom trimite o cerere echipei Primkron pentru ștergerea definitivă a
                        dealership-ului. Odată procesată, se vor șterge permanent:
                      </p>
                      <ul className="list-disc list-inside text-xs space-y-0.5 pl-2">
                        <li>Toți clienții, mașinile, deal-urile și sarcinile</li>
                        <li>Toate documentele și facturile generate</li>
                        <li>Toți membrii echipei (conturile lor vor fi șterse)</li>
                        <li>Toate fișierele încărcate (avatar-uri, contracte, atașamente)</li>
                        <li>Setările companiei, integrările ANAF și automatizările</li>
                      </ul>
                      <p>
                        Pentru a confirma cererea, scrie{' '}
                        <strong className="font-mono">ȘTERGE</strong> mai jos:
                      </p>
                      <Input
                        value={deleteAccountConfirm}
                        onChange={(e) => setDeleteAccountConfirm(e.target.value)}
                        placeholder="ȘTERGE"
                        className="h-8"
                      />
                    </div>
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="h-8" onClick={() => setDeleteAccountConfirm('')}>
                    Renunță
                  </AlertDialogCancel>
                  <AlertDialogAction
                    className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    disabled={deleteAccountConfirm !== 'ȘTERGE' || deletingAccount}
                    onClick={handleRequestDeletion}
                  >
                    {deletingAccount ? 'Se trimite...' : 'Trimite cererea'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </CardContent>
        </Card>
      )}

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
