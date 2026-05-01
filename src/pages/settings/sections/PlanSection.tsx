import { AlertTriangle, CreditCard, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

// Lazy-loaded so @stripe/stripe-js (~150KB) only ships when user opens the dialog.
const PaymentMethodDialog = lazy(() => import('@/components/billing/PaymentMethodDialog'));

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
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { type StripeInvoice, useBillingOverview } from '@/hooks/useBillingOverview';
import { type SubscriptionState, useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { supabase } from '@/integrations/supabase/client';
import { safeFormatDate } from '@/lib/utils';

// ---------- Helpers ----------

function planTagline(planCode: string | null): string {
  switch (planCode) {
    case 'basic':
      return 'Funcționalitățile esențiale pentru un dealership — €49 + TVA / lună.';
    case 'premium':
      return 'Test drive, documente, taskuri și mesaje — €79 + TVA / lună.';
    case 'enterprise':
      return 'Service, e-Factura ANAF și utilizatori nelimitați — €99 + TVA / lună.';
    case 'saas_admin':
      return 'Acces administrativ complet.';
    default:
      return 'Niciun plan activ.';
  }
}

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

function invoiceStatusLabel(status: StripeInvoice['status']): {
  label: string;
  variant: 'default' | 'secondary' | 'destructive' | 'outline';
} {
  switch (status) {
    case 'paid':
      return { label: 'Plătită', variant: 'default' };
    case 'open':
      return { label: 'Deschisă', variant: 'secondary' };
    case 'draft':
      return { label: 'Schiță', variant: 'outline' };
    case 'uncollectible':
      return { label: 'Nerecuperată', variant: 'destructive' };
    case 'void':
      return { label: 'Anulată', variant: 'outline' };
    default:
      return { label: '—', variant: 'outline' };
  }
}

function formatStripeAmount(amountMinor: number, currency: string): string {
  const value = amountMinor / 100;
  const cur = currency.toUpperCase();
  return `${value.toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
}

function brandLabel(brand: string): string {
  const map: Record<string, string> = {
    visa: 'Visa',
    mastercard: 'Mastercard',
    amex: 'American Express',
    discover: 'Discover',
    diners: 'Diners',
    jcb: 'JCB',
    unionpay: 'UnionPay',
  };
  return map[brand?.toLowerCase()] ?? brand;
}

// ---------- Component ----------

const PlanSection = () => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const { data: sub, isLoading: subLoading, refetch } = useSubscriptionStatus();
  const { data: billing, isLoading: billingLoading } = useBillingOverview();
  const [searchParams, setSearchParams] = useSearchParams();
  const [portalLoading, setPortalLoading] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);

  const isOwner = role === 'owner' || role === 'saas_admin';

  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';
  const graceLabel = sub?.graceEndsAt
    ? (safeFormatDate(sub.graceEndsAt, 'dd MMMM yyyy') ?? '—')
    : '—';

  const showGraceWarning = sub?.state === 'grace' || sub?.state === 'suspended';
  const showExpiryWarning =
    sub?.state === 'active' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= 7 &&
    sub.daysRemaining > 0;

  const hasStripeSubscription =
    sub?.state === 'active' || sub?.state === 'suspended' || sub?.state === 'grace';

  // Handle return from Stripe checkout
  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (sessionId) {
      toast.success(
        'Plata a fost procesată cu succes! Abonamentul tău va fi activat în câteva secunde.'
      );
      refetch();
      searchParams.delete('session_id');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams, refetch]);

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

  return (
    <div className="space-y-10">
      {/* ---------- Plan header ---------- */}
      <section>
        {subLoading ? (
          <div className="flex items-start gap-4">
            <Skeleton className="h-12 w-12 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-4 w-56" />
            </div>
            <Skeleton className="h-9 w-28" />
          </div>
        ) : (
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
              <CreditCard className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold">{sub?.planName ?? 'Fără abonament'}</h2>
                {sub ? stateBadge(sub.state) : stateBadge('no_subscription')}
              </div>
              <p className="text-sm text-muted-foreground mt-0.5">
                {planTagline(sub?.planCode ?? null)}
              </p>
              {sub?.expiresAt && (
                <p className="text-sm text-muted-foreground mt-0.5">
                  {sub.state === 'trial'
                    ? `Trial-ul tău expiră pe ${expiryLabel}.`
                    : billing?.subscription?.cancel_at_period_end
                      ? `Abonamentul se anulează pe ${expiryLabel}.`
                      : `Abonamentul tău se reînnoiește automat pe ${expiryLabel}.`}
                </p>
              )}
            </div>
            {isOwner && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 shrink-0"
                onClick={() => navigate('/planuri')}
              >
                Schimbă planul
              </Button>
            )}
          </div>
        )}
      </section>

      {/* ---------- Warnings ---------- */}
      {showGraceWarning && sub && (
        <div className="rounded-md border border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-950/30 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
          <div className="flex-1 min-w-0">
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
          {isOwner && (
            <Button
              size="sm"
              className="h-8 bg-red-600 hover:bg-red-700 text-white"
              onClick={handlePortal}
              disabled={portalLoading}
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Reînnoiește
            </Button>
          )}
        </div>
      )}

      {showExpiryWarning && sub && (
        <div className="rounded-md border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30 px-4 py-3 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
              Abonamentul expiră în {sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi' : 'zile'}
            </p>
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Reînnoiește înainte de {expiryLabel} pentru acces neîntrerupt.
            </p>
          </div>
          {isOwner && (
            <Button
              size="sm"
              className="h-8 bg-amber-600 hover:bg-amber-700 text-white"
              onClick={handlePortal}
              disabled={portalLoading}
            >
              Reînnoiește
            </Button>
          )}
        </div>
      )}

      {/* ---------- Payment ---------- */}
      {/* Always show for owners — even on trial they need to be able to add a
          card before the subscription kicks in. Otherwise: chicken-and-egg. */}
      {isOwner && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Plată</h3>
          {billingLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : billing?.payment_method ? (
            <div className="flex items-center justify-between gap-4 py-1">
              <div className="flex items-center gap-3 text-sm">
                <CreditCard className="h-4 w-4 text-muted-foreground" />
                <span>
                  {brandLabel(billing.payment_method.brand)} •••• {billing.payment_method.last4}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setPaymentDialogOpen(true)}
              >
                Update
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 py-1">
              <p className="text-sm text-muted-foreground">Nicio metodă de plată salvată.</p>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => setPaymentDialogOpen(true)}
              >
                Adaugă card
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Payment method dialog — Stripe Elements, lazy-loaded only when opened. */}
      {paymentDialogOpen && (
        <Suspense fallback={null}>
          <PaymentMethodDialog open={paymentDialogOpen} onOpenChange={setPaymentDialogOpen} />
        </Suspense>
      )}

      {/* ---------- Invoices ---------- */}
      {isOwner && hasStripeSubscription && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Facturi</h3>
          {billingLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : !billing?.invoices?.length ? (
            <p className="text-sm text-muted-foreground py-1">Nicio factură încă.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b">
                    <th className="font-medium py-2 pr-4">Data</th>
                    <th className="font-medium py-2 pr-4">Scadență</th>
                    <th className="font-medium py-2 pr-4">Total</th>
                    <th className="font-medium py-2 pr-4">Status</th>
                    <th className="font-medium py-2 text-right">Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {billing.invoices.map((inv) => {
                    const statusInfo = invoiceStatusLabel(inv.status);
                    return (
                      <tr key={inv.id} className="border-b last:border-0">
                        <td className="py-2.5 pr-4">
                          {safeFormatDate(
                            new Date(inv.created * 1000).toISOString(),
                            'dd MMM yyyy'
                          ) ?? '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {inv.due_date
                            ? (safeFormatDate(
                                new Date(inv.due_date * 1000).toISOString(),
                                'dd MMM yyyy'
                              ) ?? '—')
                            : '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-medium">
                          {formatStripeAmount(inv.total, inv.currency)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={statusInfo.variant} className="font-normal">
                            {statusInfo.label}
                          </Badge>
                        </td>
                        <td className="py-2.5 text-right">
                          {inv.hosted_invoice_url ? (
                            <a
                              href={inv.hosted_invoice_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline-offset-4 hover:underline inline-flex items-center gap-1"
                            >
                              Vezi
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ---------- Cancellation ---------- */}
      {isOwner && hasStripeSubscription && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Anulare</h3>
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm">
              {billing?.subscription?.cancel_at_period_end
                ? `Abonamentul va fi anulat pe ${expiryLabel}.`
                : 'Anulează planul curent.'}
            </p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-8"
                  disabled={portalLoading || billing?.subscription?.cancel_at_period_end}
                >
                  Anulează
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Anulează abonamentul?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Vei fi redirecționat către portalul de plăți Stripe pentru a confirma anularea.
                    Vei păstra acces până la {expiryLabel}.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="h-8">Renunță</AlertDialogCancel>
                  <AlertDialogAction
                    className="h-8 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={handlePortal}
                  >
                    Continuă în portal
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </section>
      )}
    </div>
  );
};

export default PlanSection;
