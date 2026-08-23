import { AlertTriangle, CreditCard, ExternalLink, Printer } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/hooks/useAuth';
import { type StripeInvoice, useBillingOverview } from '@/hooks/useBillingOverview';
import { useFacturileMeleDeAbonament } from '@/hooks/useFacturileMeleDeAbonament';
import { type SubscriptionPlanRow, useSubscriptionPlans } from '@/hooks/useSubscriptionPlans';
import {
  type SubscriptionState,
  type SubscriptionStatus,
  useSubscriptionStatus,
} from '@/hooks/useSubscriptionStatus';
import { supabase } from '@/integrations/supabase/client';
import { LINK_CONT, linkPlata } from '@/lib/marketingLinks';
import { safeFormatDate } from '@/lib/utils';

/** Adresa la care scrie dealerul când vrea altceva decât poate face singur. */
export const EMAIL_PRIMKRON = 'office@primkron.ro';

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

/**
 * Se apropie capătul accesului?
 *
 * De asta atârnă drumul spre plata pe site, arătat firmelor cărora le-am dat
 * noi acces din panou. Ownerul, 22 aug 2026: *„dacă expiră abonamentul poate
 * plăti pe site."* Cât timp mai are un an dăruit înainte, nu-l trimitem la
 * casă — l-am grăbi degeaba.
 *
 * Exportată ca să poată fi probată fără să desenăm tot ecranul.
 */
export function seApropieCapatul(sub: SubscriptionStatus | null | undefined): boolean {
  /* 🟥 Aici scria `if (!sub) return true` cu comentariul „fără niciun rând de
     abonament". Comentariul descria altceva decât făcea codul: `sub` e gol
     doar CÂT SE ÎNCARCĂ. Firma fără niciun rând vine ca
     `{ state: 'no_subscription', daysRemaining: null }` — şi cădea pe ultima
     linie, care răspundea `false`. Adică exact invers: pe cine încă nu ştiam
     îl trimiteam la casă, iar pe cine chiar n-avea abonament nu-l trimiteam.

     Nu afirmăm nimic până nu ştim. */
  if (!sub) return false;
  if (sub.state === 'no_subscription') return true;
  if (sub.state === 'expired' || sub.state === 'suspended' || sub.state === 'grace') return true;
  /* `daysRemaining` e `null` pentru administratorul Primkron şi pentru orice
     rând fără dată de sfârşit. `null <= 7` ar fi `true` în JavaScript (null se
     face 0) — o întrebare fără răspuns n-are voie să răspundă „da". */
  return sub.daysRemaining !== null && sub.daysRemaining <= 7;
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

// ---------- Component ----------

/**
 * „Plan & Facturare" — un card şi un buton.
 *
 * Ownerul, 22 aug 2026: *„arătăm un card frumos cu planul, pentru design, şi un
 * buton «Gestionează abonamentul» şi asta a fost. De acolo faci tot, şi update
 * card etc."*
 *
 * Ce a plecat de aici şi de ce:
 *
 * - **„Schimbă planul"** ducea la lista de planuri, care ducea la site. Trei
 *   paşi ca să afli un preţ. Acum e o propoziţie: ne scrii, mutăm noi.
 * - **Secţiunea „Plată"** cu dialogul de card (Stripe Elements, ~150KB) şi
 *   întoarcerea de la bancă după 3-D Secure. Toate trei se fac în portalul
 *   Stripe, unde chiar sunt pornite (`payment_method_update: true`).
 * - **Secţiunea „Anulare"** — butonul deschidea tot portalul, după o fereastră
 *   de confirmare care întreba lucrul pe care portalul îl întreabă oricum.
 * - **Aterizarea `?session_id=`** care striga „Plata a fost procesată cu
 *   succes!". Nimeni n-o trimitea vreodată aici: plata se face pe site, iar
 *   `success_url` din `web/src/app/plata/route.ts:291` duce la
 *   `primkron.ro/inregistrare/activ`. Un mesaj de sărbătoare care nu s-a
 *   aprins niciodată.
 *
 * Ce a RĂMAS, şi de ce nu e o scăpare:
 *
 * - **Lista de facturi** — în portalul Stripe istoricul de facturi e ÎNCHIS
 *   dinadins (`invoice_history: false`). Dacă o scoteam şi de aici, dealerul
 *   n-ar mai fi avut niciun loc în care să-şi vadă chitanţele.
 * - **Bannerele** de expirare/suspendare — sunt alarme, nu drumuri.
 * - **„Ce se întâmplă cu datele"** — se citeşte când totul e bine, nu când e
 *   prea târziu.
 *
 * 🟥 Butonul are nevoie de un dosar la Stripe. 4 din 6 firme din bază n-au
 * unul: le-am dat noi acces din panou, fără să treacă vreodată prin casa de
 * marcat. Pentru ele butonul ar fi răspuns cu o eroare (400), aşa că primesc o
 * explicaţie — şi, dacă li se apropie capătul, drumul spre plata pe site.
 */
const PlanSection = () => {
  const { role } = useAuth();
  const { data: sub, isLoading: subLoading } = useSubscriptionStatus();
  const { data: planuri } = useSubscriptionPlans();
  const {
    data: billing,
    isLoading: billingLoading,
    isError: billingEroare,
    refetch: reincearcaBilling,
  } = useBillingOverview();
  const [portalLoading, setPortalLoading] = useState(false);

  const isOwner = role === 'owner' || role === 'saas_admin';

  /* Facturile fiscale se cer DOAR dacă are cine să le vadă: baza refuză
     oricum un agent (42501), iar o cerere care se ştie dinainte refuzată e
     doar un 403 în consolă. */
  /* 🟥 `isPending`, nu `isLoading`. În TanStack v5, `isLoading = isPending &&
     isFetching` — o întrebare PUSĂ PE PAUZĂ (fără reţea, sau în timpul
     reconectării) are `isPending: true` dar `isFetching: false`, deci
     `isLoading` e fals, `isError` e fals şi `data` e gol. Ecranul cădea atunci
     pe ramura din urmă şi scria „Nicio factură încă" — fix minciuna pe care
     proba ei o interzice. */
  const {
    data: facturi,
    isPending: facturiSeIncarca,
    isError: facturiEroare,
    refetch: reincearcaFacturi,
  } = useFacturileMeleDeAbonament(isOwner);
  const areClientStripe = billing?.are_client_stripe === true;
  /* Există un abonament VIU la Stripe, adică ceva care se reînnoieşte singur?
     Dosarul de client nu e de-ajuns: măsurat 22 aug 2026, o firmă are dosar
     (`stripe_customer_id`) dar niciun abonament (`stripe_subscription_id` gol).
     Pentru ea, Stripe n-are ce reînnoi. */
  const areAbonamentStripe = billing?.subscription != null;
  /* Contul de administrare Primkron nu e un dealer: n-are rând de abonament,
     n-are dosar la Stripe şi n-are pe cine să întrebe de prelungire. Fără
     ramura asta ar fi citit „scrie-ne la office@primkron.ro" — adică nouă. */
  const eAdministratorPrimkron = sub?.planCode === 'saas_admin';

  const expiryLabel = sub?.expiresAt ? (safeFormatDate(sub.expiresAt, 'dd MMMM yyyy') ?? '—') : '—';

  const showGraceWarning = sub?.state === 'grace' || sub?.state === 'suspended';
  const showExpiryWarning =
    sub?.state === 'active' &&
    sub.daysRemaining !== null &&
    sub.daysRemaining <= 7 &&
    sub.daysRemaining > 0;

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

  /* Butonul de reînnoire din bannere duce în două locuri diferite, după cum a
     intrat omul la noi: cine plăteşte cu cardul îşi rezolvă totul în portal,
     cine a primit acces de la noi n-are ce căuta acolo — pe el îl trimitem la
     casa de marcat de pe site, direct pe planul pe care îl avea deja. */
  const butonDeReinnoire = (clase: string) => {
    /* Cât timp nu ştim — sau n-am putut afla — nu arătăm niciun drum: mai bine
       fără buton decât cu butonul greşit. Un abonat Stripe trimis să plătească
       pe site şi-ar cumpăra al doilea abonament. */
    if (billingLoading || billingEroare) return null;
    return areClientStripe ? (
      <Button size="sm" className={clase} onClick={handlePortal} disabled={portalLoading}>
        Reînnoiește
      </Button>
    ) : (
      <Button size="sm" className={clase} asChild>
        <a href={linkPlata(sub?.planCode)} target="_blank" rel="noopener noreferrer">
          Reînnoiește
          <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
        </a>
      </Button>
    );
  };

  return (
    <div className="space-y-6">
      {/* ---------- Cardul planului ---------- */}
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            Planul tău
          </h3>
          {isOwner && areClientStripe && (
            <Button size="xs" onClick={handlePortal} disabled={portalLoading}>
              {portalLoading ? 'Se deschide…' : 'Gestionează abonamentul'}
            </Button>
          )}
        </div>

        {subLoading ? (
          <div className="space-y-2 px-3.5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-64" />
          </div>
        ) : (
          <div className="px-3.5 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-lg font-semibold">{sub?.planName ?? 'Fără abonament'}</span>
              {stateBadge(sub?.state ?? 'no_subscription')}
            </div>
            <p className="text-sm text-muted-foreground">
              {etichetaPretului(sub?.planCode ?? null, planuri)}
              {sub?.expiresAt && (
                <>
                  {' · '}
                  {/* 🟥 Aici scria „Se reînnoiește automat pe …" pentru TOATĂ
                      lumea. Măsurat 22 aug 2026: 5 din 6 firme n-au niciun
                      abonament la Stripe, deci nu se reînnoieşte nimic — data
                      aia e ziua în care se stinge lumina, nu ziua în care se
                      ia banul. Şi se contrazicea, la câteva rânduri distanţă,
                      cu „abonamentul a fost activat de echipa Primkron, fără
                      plată cu cardul". Dintre două propoziţii care nu pot fi
                      amândouă adevărate, cea liniştitoare era cea falsă. */}
                  {sub.state === 'trial'
                    ? `Trial expiră pe ${expiryLabel}`
                    : billing?.subscription?.cancel_at_period_end
                      ? `Se anulează pe ${expiryLabel}`
                      : areAbonamentStripe
                        ? `Se reînnoiește automat pe ${expiryLabel}`
                        : `Acces până pe ${expiryLabel}`}
                </>
              )}
            </p>
          </div>
        )}

        {isOwner && (
          <div className="px-3.5 pt-4 space-y-2 text-xs text-muted-foreground">
            {/* 🟥 Aici sta o propozitie care poate MINTI. Cat timp raspunsul
                despre dosarul de la Stripe n-a venit, `are_client_stripe` e
                nedefinit, adica se citeste „nu" — iar un dealer care chiar
                plateste cu cardul ar fi citit, pentru o clipa, „abonamentul a
                fost activat de echipa Primkron, fara plata cu cardul". Fals,
                despre banii lui. Pana aflam, nu scriem nimic. */}
            {eAdministratorPrimkron ? (
              <p>Cont de administrare Primkron. Accesul vine din rol, nu dintr-un abonament.</p>
            ) : billingLoading ? (
              <Skeleton className="h-4 w-72" />
            ) : billingEroare ? (
              /* 🟥 O eroare nu e un răspuns. Dacă `billing-overview` cade —
                 Stripe picat, cheie schimbată, funcţie nepublicată — `data`
                 rămâne gol, iar ramura „firmă fără dosar la Stripe" s-ar fi
                 aprins PERMANENT: un client care plăteşte cu cardul ar fi citit
                 la nesfârşit că abonamentul i l-am dat noi gratis, fără buton
                 spre portal şi fără facturi. Spunem ce ştim: că nu ştim. */
              <p>
                Nu am putut afla acum starea abonamentului.{' '}
                <button
                  type="button"
                  onClick={() => reincearcaBilling()}
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  Încearcă din nou
                </button>
                . Dacă se repetă, scrie-ne la <span className="font-medium">{EMAIL_PRIMKRON}</span>.
              </p>
            ) : areClientStripe ? (
              /* „Poţi anula" e adevărat doar dacă există ce anula. Firma cu
                 dosar de client, dar fără abonament la Stripe, îşi poate doar
                 schimba cardul şi datele de facturare acolo. */
              <p>
                {areAbonamentStripe
                  ? 'Din „Gestionează abonamentul" schimbi cardul, vezi plățile și poți anula oricând. Te duce la Stripe, casa noastră de marcat.'
                  : 'Din „Gestionează abonamentul" îți actualizezi cardul și datele de facturare în Stripe, casa noastră de marcat.'}
              </p>
            ) : (
              <>
                <p>
                  Abonamentul a fost activat de echipa Primkron, fără plată cu cardul. Scrie-ne la{' '}
                  <span className="font-medium">{EMAIL_PRIMKRON}</span> pentru prelungire.
                </p>
                {seApropieCapatul(sub) && (
                  <Button variant="outline" size="sm" className="h-8 mt-1" asChild>
                    <a
                      href={linkPlata(sub?.planCode)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5"
                    >
                      Plătește pe primkron.ro
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
              </>
            )}
            {!eAdministratorPrimkron && (
              <p>
                Vrei alt plan? Scrie-ne la <span className="font-medium">{EMAIL_PRIMKRON}</span> și
                îl mutăm noi.
              </p>
            )}
          </div>
        )}
      </div>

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
          {isOwner && butonDeReinnoire('h-8 bg-red-600 hover:bg-red-700 text-white')}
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
          {isOwner && butonDeReinnoire('h-8 bg-amber-600 hover:bg-amber-700 text-white')}
        </div>
      )}

      {/* ---------- Facturile fiscale de abonament ---------- */}
      {/* 🟥 Ce se vedea: pe ecranul ăsta scria „Facturi", dar tabelul arăta
          chitanţele de la Stripe. Factura pe care PRIMKRON i-o emite dealerului
          — cea cu numărul din serie, cea pe care o cere contabilul — nu apărea
          nicăieri în aplicaţie.

          De ce: actul e scris pe firma PRIMKRON ca emitent, iar regula de acces
          a facturilor cere ca firma de pe rând să fie a ta. Comparaţie: factura
          de la curent e a ta, dar stă în dosarul furnizorului, iar dosarul e
          încuiat. Baza îi dă acum dealerului o fereastră prin care vede DOAR
          foile pe care scrie numele lui (`facturile_mele_de_abonament`).

          Se arată tuturor patronilor, nu doar celor cu card: o firmă care a
          primit planul din panou primeşte tot factură. „Nicio factură încă" e
          un răspuns adevărat, nu o întrebare fără răspuns.

          Nu şi administratorului Primkron: `isOwner` îl cuprinde şi pe el, iar
          el ar fi citit „Nicio factură încă. Prima apare aici după prima lună
          facturată." exact sub „Accesul vine din rol, nu dintr-un abonament".
          Două propoziţii care se contrazic pe acelaşi ecran. */}
      {isOwner && !eAdministratorPrimkron && (
        <section>
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Facturi</h3>
          </div>
          {facturiSeIncarca ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : facturiEroare ? (
            /* Nu se afirmă „n-ai facturi" când de fapt n-am putut întreba. */
            <p className="text-sm text-muted-foreground py-1">
              Nu am putut încărca facturile acum.{' '}
              <button
                type="button"
                onClick={() => void reincearcaFacturi()}
                className="text-primary underline underline-offset-4"
              >
                Încearcă din nou
              </button>
              .
            </p>
          ) : !facturi?.length ? (
            <p className="text-sm text-muted-foreground py-1">
              Nicio factură încă. Prima apare aici după prima lună facturată.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground border-b">
                    <th className="font-medium py-2 pr-4">Număr</th>
                    <th className="font-medium py-2 pr-4">Data</th>
                    <th className="font-medium py-2 pr-4">Scadență</th>
                    <th className="font-medium py-2 pr-4">Total</th>
                    <th className="font-medium py-2 pr-4">Stare</th>
                    <th className="font-medium py-2 text-right">Acțiuni</th>
                  </tr>
                </thead>
                <tbody>
                  {facturi.map((f) => {
                    const eStorno = f.tip === 'storno';
                    return (
                      <tr key={f.invoice_id} className="border-b last:border-0">
                        <td className="py-2.5 pr-4 font-medium">{f.numar}</td>
                        <td className="py-2.5 pr-4">
                          {safeFormatDate(f.emisa_la, 'dd MMM yyyy') ?? '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {/* Storno-ul n-are scadenţă: nu se încasează nimic pe el. */}
                          {f.scadenta ? (safeFormatDate(f.scadenta, 'dd MMM yyyy') ?? '—') : '—'}
                        </td>
                        <td className="py-2.5 pr-4 font-medium">
                          {f.total_ron.toLocaleString('ro-RO', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          lei
                        </td>
                        <td className="py-2.5 pr-4">
                          {eStorno ? (
                            <Badge variant="outline" className="font-normal">
                              Storno
                            </Badge>
                          ) : f.platita ? (
                            <Badge variant="default" className="font-normal">
                              Plătită
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="font-normal">
                              De plătit
                            </Badge>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-3">
                            {!eStorno && !f.platita && f.link_de_plata && (
                              <a
                                href={f.link_de_plata}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                              >
                                Plătește
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            <Link
                              to={`/setari/plan/facturi/${f.invoice_id}`}
                              className="text-primary underline-offset-4 hover:underline inline-flex items-center gap-1"
                            >
                              Vezi
                              <Printer className="h-3 w-3" />
                            </Link>
                          </div>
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

      {/* ---------- Plăţi cu cardul (Stripe) ---------- */}
      {/* 🟥 Tabelul ăsta se numea „Facturi". Nu era. El arată ce ştie STRIPE —
          chitanţe de plată cu cardul. Actul FISCAL, cel cu numărul din serie şi
          cu antetul cerut de lege, e tabelul de deasupra. Două hârtii diferite
          nu pot purta acelaşi nume: contabilul cere factura, nu dovada că a
          trecut cardul.

          Rămâne aici fiindcă în portalul Stripe istoricul e ÎNCHIS dinadins, şi
          fiindcă e singurul loc în care se vede o plată pentru care factura
          noastră încă n-a ieşit. Se arată doar firmelor care au dosar la
          Stripe: una care n-a plătit niciodată cu cardul n-are ce vedea, iar un
          tabel gol e o întrebare fără răspuns. */}
      {isOwner && areClientStripe && (
        <section>
          {/* INV-9: header h-8 even without right-side action */}
          <div className="flex items-center justify-between mb-4 h-8">
            <h3 className="text-sm font-semibold">Plăți cu cardul</h3>
          </div>
          {billingLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-9 w-full" />
              ))}
            </div>
          ) : !billing?.invoices?.length ? (
            <p className="text-sm text-muted-foreground py-1">Nicio plată cu cardul încă.</p>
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
