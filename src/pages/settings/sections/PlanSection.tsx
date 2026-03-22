import { AlertTriangle, Car, CreditCard, HardDrive, RefreshCw, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { useSubscriptionStatus, type SubscriptionState } from '@/hooks/useSubscriptionStatus';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { safeFormatDate } from '@/lib/utils';

// ---------- Badge helpers ----------

function stateBadge(state: SubscriptionState) {
  switch (state) {
    case 'trial':
      return <Badge className="bg-yellow-500 hover:bg-yellow-500 text-white">Trial</Badge>;
    case 'active':
      return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Activ</Badge>;
    case 'suspended':
      return <Badge className="bg-orange-500 hover:bg-orange-500 text-white">Suspendat</Badge>;
    case 'expired':
      return <Badge className="bg-red-600 hover:bg-red-600 text-white">Expirat</Badge>;
    case 'grace':
      return <Badge className="bg-red-500 hover:bg-red-500 text-white">Perioadă de grație</Badge>;
    case 'no_subscription':
    default:
      return <Badge variant="secondary">Fără abonament</Badge>;
  }
}

// ---------- Component ----------

const PlanSection = () => {
  const { role } = useAuth();
  const { data: sub, isLoading: subLoading } = useSubscriptionStatus();
  const { members } = useTeamMembers();

  const isOwner = role === 'owner' || role === 'saas_admin';
  const activeCount = members.filter((m) => m.is_active).length;
  const maxSeats = 3;
  const seatPercent = Math.min((activeCount / maxSeats) * 100, 100);

  // Format expiry date in Romanian locale
  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';

  const graceLabel = sub?.graceEndsAt
    ? (safeFormatDate(sub.graceEndsAt, 'dd MMMM yyyy') ?? '—')
    : '—';

  // Show grace period warning
  const showGraceWarning = sub?.state === 'grace' || sub?.state === 'suspended';
  // Show trial warning
  const showTrialWarning = sub?.state === 'trial' && (sub.daysRemaining ?? 0) <= 14;
  // Show pre-expiry warning (active, ≤7 days remaining)
  const showExpiryWarning =
    sub?.state === 'active' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= 7 &&
    sub.daysRemaining > 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        {/* Plan Curent */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Planul Curent</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {subLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{sub?.planName ?? 'Fără abonament'}</span>
                  {sub ? stateBadge(sub.state) : stateBadge('no_subscription')}
                </div>

                {sub?.expiresAt && (
                  <div className="space-y-1">
                    <p className="text-sm text-muted-foreground">
                      {sub.state === 'trial' ? 'Trial până la' : 'Valabil până la'}
                    </p>
                    <p className="text-sm font-medium">{expiryLabel}</p>
                    {sub.daysRemaining !== null && sub.daysRemaining > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi rămasă' : 'zile rămase'}
                      </p>
                    )}
                  </div>
                )}

                {isOwner ? (
                  <Button
                    variant="outline"
                    className="w-full rounded-md"
                    onClick={() => window.open('https://primkron.ro/planuri', '_blank')}
                  >
                    {sub?.state === 'active' || sub?.state === 'trial'
                      ? 'Upgrade Plan'
                      : 'Reînnoiește Abonament'}
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Contactează administratorul pentru modificări de plan.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {/* Utilizare */}
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Utilizare</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  Locuri
                </span>
                <span className="font-medium">
                  {activeCount} / {maxSeats}
                </span>
              </div>
              <Progress value={seatPercent} className="h-2" />
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Car className="h-3.5 w-3.5" />
                Mașini
              </span>
              <span className="font-medium">24 / ∞</span>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5" />
                Stocare
              </span>
              <span className="font-medium">— / —</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Grace period warning */}
      {showGraceWarning && sub && (
        <Card className="rounded-md border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
              <div>
                <p className="text-sm font-medium text-red-800 dark:text-red-200">
                  {sub.state === 'suspended'
                    ? 'Abonament suspendat — plată eșuată'
                    : 'Perioadă de grație activă'}
                </p>
                <p className="text-xs text-red-600 dark:text-red-400">
                  Accesul CRM expiră pe {graceLabel}
                  {sub.daysGraceRemaining !== null && sub.daysGraceRemaining > 0 && (
                    <>
                      {' '}
                      ({sub.daysGraceRemaining} {sub.daysGraceRemaining === 1 ? 'zi' : 'zile'})
                    </>
                  )}
                  .
                </p>
              </div>
            </div>
            {isOwner && (
              <Button
                className="rounded-md bg-red-600 hover:bg-red-700 text-white"
                onClick={() => window.open('https://primkron.ro/planuri', '_blank')}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reînnoiește
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pre-expiry warning (active, ≤7 days) */}
      {showExpiryWarning && sub && (
        <Card className="rounded-md border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                  Abonamentul expiră în {sub.daysRemaining}{' '}
                  {sub.daysRemaining === 1 ? 'zi' : 'zile'}
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Reînnoiește înainte de {expiryLabel} pentru acces neîntrerupt.
                </p>
              </div>
            </div>
            {isOwner && (
              <Button
                className="rounded-md bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => window.open('https://primkron.ro/planuri', '_blank')}
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Reînnoiește
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Trial Banner */}
      {showTrialWarning && sub && (
        <Card className="rounded-md border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30">
          <CardContent className="flex flex-col items-center gap-3 py-6 sm:flex-row sm:justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                  {sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi rămasă' : 'zile rămase'} din
                  perioada de trial
                </p>
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Alege un plan pentru a continua să folosești Primkron.
                </p>
              </div>
            </div>
            {isOwner && (
              <Button
                className="rounded-md bg-amber-600 hover:bg-amber-700 text-white"
                onClick={() => window.open('https://primkron.ro/planuri', '_blank')}
              >
                Alege un plan
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Anulează Abonament */}
      <Card className="rounded-md">
        <CardContent className="flex items-center justify-between py-4">
          <div>
            <p className="text-sm font-medium">Anulează Abonament</p>
            <p className="text-xs text-muted-foreground">
              Integrarea cu plăți va fi disponibilă în curând.
            </p>
          </div>
          <Button variant="outline" className="rounded-md text-destructive" disabled>
            Anulează
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default PlanSection;
