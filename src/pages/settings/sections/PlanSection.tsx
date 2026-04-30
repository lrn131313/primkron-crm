import {
  AlertTriangle,
  Car,
  Check,
  CreditCard,
  Crown,
  ExternalLink,
  FileText,
  HardDrive,
  Loader2,
  RefreshCw,
  Rocket,
  Star,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { type SubscriptionState, useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { useTeamMembers } from '@/hooks/useTeamMembers';
import { supabase } from '@/integrations/supabase/client';
import { safeFormatDate } from '@/lib/utils';
import ReferralSection from './ReferralSection';

// ---------- Stripe price config ----------

interface PlanConfig {
  name: string;
  icon: typeof Star;
  monthlyPrice: number;
  annualMonthlyPrice: number;
  monthlyPriceId: string;
  annualPriceId: string;
  planCode: string; // matches subscription_plans.code
  seats: number;
  features: string[];
  recommended?: boolean;
}

const PLANS: PlanConfig[] = [
  {
    name: 'Starter',
    icon: Star,
    monthlyPrice: 195,
    annualMonthlyPrice: 163, // ~195 * 10/12
    monthlyPriceId: 'price_1THnyWDI89ULigW3mexFjAC9',
    annualPriceId: 'price_1THnyXDI89ULigW3BlGLf0aq',
    planCode: 'basic',
    seats: 3,
    features: [
      'Dashboard',
      'Inventar',
      'Clienți',
      'Lead-uri',
      'Documente',
      'Calendar',
      '1 punct de lucru',
    ],
  },
  {
    name: 'Professional',
    icon: Crown,
    monthlyPrice: 345,
    annualMonthlyPrice: 288, // ~345 * 10/12
    monthlyPriceId: 'price_1THnyXDI89ULigW3LJ5t4mvi',
    annualPriceId: 'price_1THnyYDI89ULigW3NNZCzkoT',
    planCode: 'premium',
    seats: 8,
    features: [
      'Totul din Starter +',
      'Rapoarte avansate',
      'Automatizări',
      'e-Factura',
      'Service',
      '3 puncte de lucru',
      'Suport prioritar',
    ],
    recommended: true,
  },
  {
    name: 'Business',
    icon: Rocket,
    monthlyPrice: 495,
    annualMonthlyPrice: 413, // ~495 * 10/12
    monthlyPriceId: 'price_1THnyYDI89ULigW3KklmZTnJ',
    annualPriceId: 'price_1THnyZDI89ULigW3ZSYRFNnq',
    planCode: 'enterprise',
    seats: 20,
    features: [
      'Totul din Professional +',
      'API access',
      'Puncte de lucru nelimitate',
      'Manager dedicat',
      'SLA garantat',
      'Onboarding personalizat',
    ],
  },
];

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
    default:
      return <Badge variant="secondary">Fără abonament</Badge>;
  }
}

// ---------- Component ----------

const PlanSection = () => {
  const { role } = useAuth();
  const { data: sub, isLoading: subLoading, refetch } = useSubscriptionStatus();
  const { members } = useTeamMembers();
  const [searchParams, setSearchParams] = useSearchParams();
  const [annual, setAnnual] = useState(false);
  const [loadingPriceId, setLoadingPriceId] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);

  const isOwner = role === 'owner' || role === 'saas_admin';
  const activeCount = members.filter((m) => m.is_active).length;
  const currentPlan = sub?.planCode ?? 'basic';
  const maxSeats = currentPlan === 'basic' ? 3 : currentPlan === 'premium' ? 8 : 20;
  const seatPercent = Math.min((activeCount / maxSeats) * 100, 100);

  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';
  const graceLabel = sub?.graceEndsAt
    ? (safeFormatDate(sub.graceEndsAt, 'dd MMMM yyyy') ?? '—')
    : '—';

  const showGraceWarning = sub?.state === 'grace' || sub?.state === 'suspended';
  const showTrialWarning = sub?.state === 'trial' && (sub.daysRemaining ?? 0) <= 14;
  const showExpiryWarning =
    sub?.state === 'active' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= 7 &&
    sub.daysRemaining > 0;

  // Has an active Stripe subscription (not trial, not no_subscription)
  const hasStripeSubscription =
    sub?.state === 'active' || sub?.state === 'suspended' || sub?.state === 'grace';

  // ---------- Handle return from Stripe checkout ----------

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (sessionId) {
      toast.success(
        'Plata a fost procesată cu succes! Abonamentul tău va fi activat în câteva secunde.'
      );
      refetch();
      // Clean up URL
      searchParams.delete('session_id');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, refetch]);

  // ---------- Checkout handler ----------

  const handleCheckout = useCallback(async (priceId: string) => {
    setLoadingPriceId(priceId);
    try {
      const { data, error } = await supabase.functions.invoke('create-checkout-session', {
        body: { price_id: priceId },
      });

      if (error) {
        toast.error('Eroare la inițierea plății. Încearcă din nou.');
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        toast.error('Nu s-a putut genera link-ul de plată.');
      }
    } catch {
      toast.error('Eroare la inițierea plății.');
    } finally {
      setLoadingPriceId(null);
    }
  }, []);

  // ---------- Portal handler ----------

  const handlePortal = useCallback(async () => {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('create-portal-session', {
        body: {},
      });

      if (error) {
        toast.error('Eroare la deschiderea portalului de plăți.');
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        toast.error('Nu s-a putut deschide portalul de plăți.');
      }
    } catch {
      toast.error('Eroare la deschiderea portalului.');
    } finally {
      setPortalLoading(false);
    }
  }, []);

  // ---------- Plan button logic ----------

  function getPlanButton(plan: PlanConfig) {
    const priceId = annual ? plan.annualPriceId : plan.monthlyPriceId;
    const isCurrentPlan = sub?.planCode === plan.planCode;
    const isLoading = loadingPriceId === priceId;

    if (isCurrentPlan && sub?.state === 'active') {
      return (
        <Button variant="outline" className="w-full rounded-md" disabled>
          Planul tău actual
        </Button>
      );
    }

    // Determine button label
    let label = 'Abonează-te';
    if (sub?.state === 'active' && sub?.planCode) {
      const currentPlanIndex = PLANS.findIndex((p) => p.planCode === sub.planCode);
      const targetPlanIndex = PLANS.findIndex((p) => p.planCode === plan.planCode);
      if (targetPlanIndex > currentPlanIndex) {
        label = 'Upgrade';
      } else if (targetPlanIndex < currentPlanIndex) {
        label = 'Downgrade';
      }
    }

    return (
      <Button
        variant={plan.recommended ? 'default' : 'outline'}
        className="w-full rounded-md"
        disabled={isLoading || !isOwner}
        onClick={() => handleCheckout(priceId)}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Se procesează...
          </>
        ) : (
          label
        )}
      </Button>
    );
  }

  return (
    <div className="space-y-6">
      {/* Current plan + usage row */}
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

                {isOwner && hasStripeSubscription && (
                  <Button
                    variant="outline"
                    className="w-full rounded-md"
                    disabled={portalLoading}
                    onClick={handlePortal}
                  >
                    {portalLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Se deschide...
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Gestionează abonamentul
                      </>
                    )}
                  </Button>
                )}

                {!isOwner && (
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
              <span className="font-medium">— / ∞</span>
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
                onClick={handlePortal}
                disabled={portalLoading}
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
                onClick={handlePortal}
                disabled={portalLoading}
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
                  Alege un plan de mai jos pentru a continua să folosești Primkron.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ---------- Plan selection cards ---------- */}
      {isOwner && (
        <>
          <div className="space-y-3">
            <h3 className="text-lg font-semibold">Alege un plan</h3>

            {/* Billing toggle */}
            <div className="flex items-center gap-3">
              <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
                Lunar
              </Label>
              <Switch id="billing-toggle" checked={annual} onCheckedChange={setAnnual} />
              <Label htmlFor="billing-toggle" className="text-sm cursor-pointer">
                Anual
              </Label>
              {annual && (
                <Badge variant="secondary" className="ml-1 text-xs">
                  Economisești 2 luni
                </Badge>
              )}
            </div>
          </div>

          {/* Plan cards */}
          <div className="grid gap-4 md:grid-cols-3">
            {PLANS.map((plan) => {
              const price = annual ? plan.annualMonthlyPrice : plan.monthlyPrice;
              const isCurrentPlan = sub?.planCode === plan.planCode && sub?.state === 'active';

              return (
                <Card
                  key={plan.planCode}
                  className={`rounded-md relative flex flex-col ${
                    plan.recommended ? 'border-primary shadow-lg ring-1 ring-primary/20' : ''
                  } ${isCurrentPlan ? 'ring-2 ring-emerald-500 border-emerald-500' : ''}`}
                >
                  {plan.recommended && !isCurrentPlan && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-primary text-primary-foreground rounded-md px-3">
                        Recomandat
                      </Badge>
                    </div>
                  )}
                  {isCurrentPlan && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-emerald-600 text-white rounded-md px-3">
                        Plan activ
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="pb-4 pt-6">
                    <div className="flex items-center gap-2">
                      <plan.icon className="h-5 w-5 text-primary" />
                      <CardTitle className="text-lg">{plan.name}</CardTitle>
                    </div>
                    <div className="mt-3">
                      <span className="text-3xl font-bold">{price} RON</span>
                      <span className="text-muted-foreground text-sm"> / lună</span>
                    </div>
                    <CardDescription className="mt-1">
                      {plan.seats} utilizatori incluși
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="flex-1 flex flex-col">
                    <ul className="space-y-2.5 flex-1">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2 text-sm">
                          <Check className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6">{getPlanButton(plan)}</div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Istoric facturi — links to Stripe portal until inline list ships */}
      {isOwner && hasStripeSubscription && (
        <Card className="rounded-md">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base">Istoric facturi</CardTitle>
            </div>
            <CardDescription>
              Vezi și descarcă facturile emise pentru abonamentul tău.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              Facturile sunt disponibile în portalul de plăți Stripe.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-md"
              disabled={portalLoading}
              onClick={handlePortal}
            >
              {portalLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <ExternalLink className="h-4 w-4 mr-1.5" />
                  Vezi facturile
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* No Stripe subscription yet — show disabled cancel */}
      {isOwner && !hasStripeSubscription && sub?.state !== 'no_subscription' && (
        <Card className="rounded-md">
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium">Anulează abonament</p>
              <p className="text-xs text-muted-foreground">
                Alege un plan de mai sus pentru a activa abonamentul.
              </p>
            </div>
            <Button variant="outline" className="rounded-md text-destructive" disabled>
              Anulează
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Recomandă — merged into Plan & Facturare per 7-tab restructure */}
      {isOwner && <ReferralSection />}
    </div>
  );
};

export default PlanSection;
