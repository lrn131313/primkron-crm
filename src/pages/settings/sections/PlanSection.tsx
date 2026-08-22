import { AlertTriangle, CreditCard, ExternalLink, RefreshCw } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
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
import { type SubscriptionPlanRow, useSubscriptionPlans } from '@/hooks/useSubscriptionPlans';
import { type SubscriptionState, useSubscriptionStatus } from '@/hooks/useSubscriptionStatus';
import { supabase } from '@/integrations/supabase/client';
import { citesteIntoarcereaDeLaBanca, stergeUrmeleIntoarcerii } from '@/lib/billing/intoarcere3ds';
import { promoveazaCardul } from '@/lib/billing/promoveazaCardul';
import { LINK_CONT } from '@/lib/marketingLinks';
import { safeFormatDate } from '@/lib/utils';

// ---------- Helpers ----------

/**
 * Prețul planului, în lei, luat din bază.
 *
 * 🟥 Până pe 22 aug 2026 scria aici, cu mâna, „€99 + TVA / lună". Dealerul e
 * taxat 519 LEI. Ecranul mințea despre bani — nu cu mult, dar despre bani nu se
 * minte deloc. Regula proiectului: prețul e DOAR în lei (257 / 414 / 519).
 *
 * Un preț scris de mână se desparte în tăcere de cel real: se schimbă într-un
 * loc și rămâne vechi în celălalt. Adevărul stă în `subscription_plans.price_ron`.
 *
 * Zero nu înseamnă „gratis", înseamnă „nu s-a completat" — deci „—", nu „0 lei".
 */
export function etichetaPretului(
  planCode: string | null,
  planuri: SubscriptionPlanRow[] | undefined
): string {
  if (planCode === 'saas_admin') return 'Acces administrativ';
  if (!planCode) return '—';
  const plan = planuri?.find((p) => p.code === planCode);
  if (!plan || !plan.priceRon) return '—';
  return `${plan.priceRon.toLocaleString('ro-RO')} lei + TVA / lună`;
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

/**
 * Mai are omul ceva de plătit pe factura asta?
 *
 * 🟥 De asta atârnă butonul. Până pe 20 aug 2026 fiecare rând avea acelaşi link
 * palid, „Vezi" — şi pentru o factură achitată acum trei luni, şi pentru una
 * neplătită căreia îi expiră scadenţa mâine. Dealerul căruia îi picase cardul
 * primea un mesaj care-i spunea că are cinci zile, şi niciun loc vizibil în care
 * să plătească.
 *
 * `open` = Stripe a emis-o şi aşteaptă banii. `uncollectible` = Stripe a renunţat
 * să mai încerce, dar omul TOT poate plăti din pagina lui — de-aia intră şi ea.
 * Exportată ca să poată fi probată fără să desenăm tot ecranul.
 */
export function facturaSePoatePlati(status: StripeInvoice['status']): boolean {
  return status === 'open' || status === 'uncollectible';
}

function invoiceStatusLabel(status: StripeInvoice['status']): {
  label: string;
  variant: 'default' | 'secondary' | 'destructive' | 'outline';
} {
  switch (status) {
    case 'paid':
      return { label: 'Plătită', variant: 'default' };
    case 'open':
      // „Deschisă" e limbaj de contabil. Pentru dealer, întrebarea e una singură.
      return { label: 'De plătit', variant: 'secondary' };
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
  const { data: planuri } = useSubscriptionPlans();
  const {
    data: billing,
    isLoading: billingLoading,
    refetch: refetchBilling,
  } = useBillingOverview();
  const [searchParams, setSearchParams] = useSearchParams();
  const [portalLoading, setPortalLoading] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);

  const isOwner = role === 'owner' || role === 'saas_admin';

  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';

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

  /* Întoarcerea de la banca clientului, după confirmarea cardului.
     Banca a scos omul de pe pagină, deci codul din dialog n-a apucat să facă
     din cardul nou cardul implicit. O facem aici, la aterizare.
     Vezi `src/lib/billing/intoarcere3ds.ts`. */
  const intoarcereTratata = useRef(false);
  useEffect(() => {
    const intoarcere = citesteIntoarcereaDeLaBanca(window.location.search);
    if (!intoarcere || intoarcereTratata.current) return;
    intoarcereTratata.current = true;

    const curataAdresa = () =>
      navigate(
        {
          pathname: window.location.pathname,
          search: stergeUrmeleIntoarcerii(window.location.search),
        },
        { replace: true }
      );

    if (!intoarcere.reusit) {
      toast.error('Banca nu a confirmat cardul. Cardul vechi rămâne cel folosit la facturare.');
      curataAdresa();
      return;
    }

    promoveazaCardul(intoarcere.setupIntentId).then((rezultat) => {
      if (rezultat.fel === 'reusit') {
        toast.success('Cardul a fost salvat și va fi folosit la următoarea facturare.');
        refetchBilling();
      } else {
        toast.error(rezultat.motiv);
      }
      curataAdresa();
    });
  }, [navigate, refetchBilling]);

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
        {/* INV-9: header h-8 + button on same row */}
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold">Plan</h3>
          {isOwner && (
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => navigate('/planuri')}
            >
              Schimbă planul
            </Button>
          )}
        </div>
        {subLoading ? (
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-64" />
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium">{sub?.planName ?? 'Fără abonament'}</span>
              {sub ? stateBadge(sub.state) : stateBadge('no_subscription')}
            </div>
            <p className="text-sm text-muted-foreground">
              {etichetaPretului(sub?.planCode ?? null, planuri)}
              {sub?.expiresAt && (
                <>
                  {' · '}
                  {sub.state === 'trial'
                    ? `Trial expiră pe ${expiryLabel}`
                    : billing?.subscription?.cancel_at_period_end
                      ? `Se anulează pe ${expiryLabel}`
                      : `Se reînnoiește automat pe ${expiryLabel}`}
                </>
              )}
            </p>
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
                : 'Abonament anulat — mai ai zilele plătite'}
            </p>
            {/* Aceeaşi dată ca „expiră pe": accesul se opreşte exact când se
                termină perioada plătită, fără prelungire. */}
            <p className="text-xs text-red-600 dark:text-red-400">
              Accesul CRM se oprește pe {expiryLabel}
              {sub.daysRemaining !== null && sub.daysRemaining > 0 && (
                <>
                  {' '}
                  ({sub.daysRemaining} {sub.daysRemaining === 1 ? 'zi' : 'zile'})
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
        <section>
          {/* INV-9: header h-8 + button on same row */}
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Plată</h3>
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setPaymentDialogOpen(true)}
            >
              {billing?.payment_method ? 'Update' : 'Adaugă card'}
            </Button>
          </div>
          {billingLoading ? (
            <Skeleton className="h-6 w-48" />
          ) : billing?.payment_method ? (
            <div className="flex items-center gap-3 text-sm">
              <CreditCard className="h-4 w-4 text-muted-foreground" />
              <span>
                {brandLabel(billing.payment_method.brand)} •••• {billing.payment_method.last4}
              </span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Nicio metodă de plată salvată.</p>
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
        <section>
          {/* INV-9: header h-8 even without right-side action */}
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Facturi</h3>
          </div>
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
                    const dePlata = facturaSePoatePlati(inv.status);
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
                              className={
                                dePlata
                                  ? 'inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors'
                                  : 'text-primary underline-offset-4 hover:underline inline-flex items-center gap-1'
                              }
                            >
                              {dePlata ? 'Plătește' : 'Vezi'}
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
        <section>
          {/* INV-9: header h-8 + button on same row */}
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Anulare</h3>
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
          <p className="text-sm">
            {billing?.subscription?.cancel_at_period_end
              ? `Abonamentul va fi anulat pe ${expiryLabel}.`
              : 'Anulează planul curent.'}
          </p>
        </section>
      )}

      {/* ---------- Ce se întâmplă cu datele ---------- */}
      {/* Anunţul cerut de owner: trebuie citit ŞI când totul e în regulă, nu
          doar când e prea târziu. Vezi specificaţia din
          `docs/superpowers/specs/2026-08-12-stergerea-datelor-90-zile-design.md`.

          Stil aşezat, nu roşu: e o informaţie permanentă, iar o alarmă care
          stă aprinsă tot anul se învaţă şi încetează să mai fie citită.

          🟥 Textul spune „din ziua 14 fără abonament", nu „oricând". Arhiva
          apare DOAR pe lipsă de abonament şi dispare la reactivare — un abonat
          activ n-are ce descărca. Prima formulare din specificaţie promitea
          „oricând" şi ar fi fost exact felul de minciună pe care am şters-o
          de pe ecranul de blocare („datele se păstrează 90 de zile"). */}
      <section>
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold">Ce se întâmplă cu datele</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Dacă abonamentul rămâne inactiv 90 de zile, datele se șterg definitiv, inclusiv conturile
          echipei. Din ziua 14 fără abonament găsești în contul tău de pe{' '}
          <a
            href={LINK_CONT}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4 hover:text-foreground"
          >
            primkron.ro
          </a>{' '}
          o arhivă completă, disponibilă până în ziua 90.
        </p>
      </section>
    </div>
  );
};

export default PlanSection;
