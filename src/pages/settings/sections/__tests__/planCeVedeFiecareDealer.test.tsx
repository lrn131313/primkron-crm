import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingOverview } from '@/hooks/useBillingOverview';
import type { RandFacturaMea } from '@/hooks/useFacturileMeleDeAbonament';
import type { SubscriptionStatus } from '@/hooks/useSubscriptionStatus';

/**
 * Ce vede fiecare fel de dealer pe „Plan & Facturare"?
 *
 * ## De ce e nevoie de proba asta
 *
 * Ecranul s-a rupt în DOUĂ drumuri, după cum a intrat omul la noi:
 *
 * - **Cu dosar la Stripe** — a plătit cu cardul. Vede butonul unic
 *   „Gestionează abonamentul" şi lista de facturi.
 * - **Fără dosar** — i-am dat noi acces din panou. 4 din 6 firme din bază sunt
 *   aşa. Butonul nu i se arată deloc: `create-portal-session` i-ar răspunde cu
 *   400, adică un buton care dă eroare. Primeşte o explicaţie şi, DOAR când i
 *   se apropie capătul, drumul spre plata pe site.
 *
 * Ramura a doua n-o poate vedea nimeni în browser fără să se logheze cu contul
 * altei firme — de-aia se probează aici, cu cârligele înlocuite cu păpuşi.
 *
 * Comparaţie: în loc să conduci maşina pe patru drumuri diferite ca să vezi cum
 * se comportă, o pui pe standul de probe şi îi înveleşti roţile pe rând.
 */

const mockAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mockAuth() }));

const mockSub = vi.fn();
vi.mock('@/hooks/useSubscriptionStatus', () => ({
  useSubscriptionStatus: () => mockSub(),
}));

const mockPlanuri = vi.fn();
vi.mock('@/hooks/useSubscriptionPlans', () => ({
  useSubscriptionPlans: () => mockPlanuri(),
}));

const mockBilling = vi.fn();
vi.mock('@/hooks/useBillingOverview', () => ({
  useBillingOverview: () => mockBilling(),
}));

const mockFacturi = vi.fn();
vi.mock('@/hooks/useFacturileMeleDeAbonament', () => ({
  useFacturileMeleDeAbonament: (activ: boolean) => mockFacturi(activ),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: vi.fn() } },
}));

import PlanSection from '../PlanSection';

const PLANURI = [
  {
    id: '1',
    code: 'enterprise',
    name: 'Platinum',
    features: [],
    priceRon: 519,
    priceEur: 99,
    billingInterval: 'monthly',
  },
];

function abonament(peste: Partial<SubscriptionStatus> = {}): SubscriptionStatus {
  return {
    state: 'active',
    planName: 'Platinum',
    planCode: 'enterprise',
    expiresAt: '2027-05-04T00:00:00Z',
    daysRemaining: 300,
    isActive: true,
    seats: { kind: 'unlimited' },
    ...peste,
  };
}

function facturare(peste: Partial<BillingOverview> = {}): BillingOverview {
  return {
    invoices: [],
    payment_method: null,
    subscription: null,
    are_client_stripe: false,
    ...peste,
  };
}

function aseaza({
  rol = 'owner',
  sub = abonament(),
  billing = facturare(),
  seIncarca = false,
  aEsuat = false,
  facturi = [],
}: {
  rol?: string;
  sub?: SubscriptionStatus | null;
  billing?: BillingOverview;
  /** Răspunsul despre dosarul de la Stripe încă n-a venit. */
  seIncarca?: boolean;
  /** Întrebarea despre Stripe a picat de tot (Stripe căzut, cheie schimbată). */
  aEsuat?: boolean;
  /** Facturile fiscale ale firmei — implicit niciuna. */
  facturi?: RandFacturaMea[];
} = {}) {
  mockAuth.mockReturnValue({ role: rol });
  mockSub.mockReturnValue({ data: sub, isLoading: false });
  mockPlanuri.mockReturnValue({ data: PLANURI });
  mockBilling.mockReturnValue({
    data: seIncarca || aEsuat ? undefined : billing,
    isLoading: seIncarca,
    isError: aEsuat,
    refetch: vi.fn(),
  });
  /* Facturile fiscale au proba lor separată
     (`facturileFiscaleAleDealerului.test.tsx`); aici sunt doar o roată
     învelită, ca standul de probe să nu cadă din alt motiv. */
  mockFacturi.mockReturnValue({
    data: facturi,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  render(<PlanSection />);
}

beforeEach(() => vi.clearAllMocks());

describe('dealerul CU dosar la Stripe', () => {
  it('vede butonul unic, preţul în lei şi lista de facturi', () => {
    aseaza({ billing: facturare({ are_client_stripe: true }) });

    expect(screen.getByRole('button', { name: 'Gestionează abonamentul' })).toBeInTheDocument();
    // Preţul stă în aceeaşi propoziţie cu data reînnoirii, deci se caută
    // ca bucată din text, nu ca text întreg.
    expect(screen.getByText(/519 lei \+ TVA \/ lună/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Facturi' })).toBeInTheDocument();
    expect(screen.queryByText(/activat de echipa Primkron/)).not.toBeInTheDocument();
  });
});

describe('dealerul FĂRĂ dosar la Stripe', () => {
  it('🟥 NU vede butonul spre portal — i-ar răspunde cu eroare', () => {
    aseaza();
    expect(
      screen.queryByRole('button', { name: 'Gestionează abonamentul' })
    ).not.toBeInTheDocument();
    expect(screen.getByText(/activat de echipa Primkron/)).toBeInTheDocument();
  });

  it('cu luni înainte, nu e trimis la casa de marcat', () => {
    aseaza({ sub: abonament({ daysRemaining: 300 }) });
    expect(
      screen.queryByRole('link', { name: /Plătește pe primkron\.ro/ })
    ).not.toBeInTheDocument();
  });

  it('când i se apropie capătul, primeşte drumul spre plata pe site', () => {
    aseaza({ sub: abonament({ daysRemaining: 3 }) });
    const link = screen.getByRole('link', { name: /Plătește pe primkron\.ro/ });
    // Direct pe planul pe care îl avea deja: un pas mai puţin fix acolo unde
    // vrem cei mai puţini. `enterprise` se cheamă `platinum` pe site.
    expect(link).toHaveAttribute('href', 'https://primkron.ro/plata?plan=platinum');
  });

  /* 🟥 Proba asta cerea, până pe 23 aug 2026, ca titlul „Facturi" să LIPSEASCĂ.
     Avea dreptate atunci: tabelul se numea „Facturi" dar arăta chitanţele de la
     Stripe, iar o firmă fără card n-avea ce chitanţe să vadă.

     Acum sunt două tabele, cu două nume adevărate: „Facturi" = actele fiscale
     pe care i le emite Primkron (le primeşte ORICE firmă, şi cea cu planul dat
     din panou), „Plăţi cu cardul" = ce ştie Stripe. Ce trebuie să lipsească e
     al doilea, nu primul. */
  it('nu i se arată tabelul de plăţi cu cardul — n-are ce chitanţe să vadă', () => {
    aseaza();
    expect(screen.queryByRole('heading', { name: 'Plăți cu cardul' })).not.toBeInTheDocument();
  });

  it('dar îşi vede rubrica de facturi fiscale, cu răspunsul cinstit „încă niciuna"', () => {
    aseaza();
    expect(screen.getByRole('heading', { name: 'Facturi' })).toBeInTheDocument();
    expect(screen.getByText(/Nicio factură încă/)).toBeInTheDocument();
  });
});

describe('cât timp nu ştim încă dacă are dosar la Stripe', () => {
  it('🟥 nu i se spune că abonamentul i l-a dat echipa — ar fi o minciună despre bani', () => {
    /* Cazul care doare: un dealer care CHIAR plăteşte cu cardul. Cât timp
       răspunsul n-a venit, `are_client_stripe` e nedefinit, adică „nu" — şi
       pentru o clipă ar fi citit „activat de echipa Primkron, fără plată cu
       cardul". Fals. Până aflăm, nu scriem nimic. */
    aseaza({ seIncarca: true });
    expect(screen.queryByText(/activat de echipa Primkron/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Plătește pe primkron\.ro/ })
    ).not.toBeInTheDocument();
  });

  it('nici butonul spre portal nu apare până nu ştim', () => {
    aseaza({ seIncarca: true });
    expect(
      screen.queryByRole('button', { name: 'Gestionează abonamentul' })
    ).not.toBeInTheDocument();
  });

  it('bannerul de expirare nu arată un drum ghicit', () => {
    aseaza({ seIncarca: true, sub: abonament({ state: 'suspended', daysRemaining: 2 }) });
    expect(screen.queryByRole('button', { name: 'Reînnoiește' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reînnoiește' })).not.toBeInTheDocument();
    // Alarma în sine RĂMÂNE — e o informaţie, nu un drum.
    expect(screen.getByText(/Abonament suspendat/)).toBeInTheDocument();
  });
});

describe('🟥 „Se reînnoiește automat" se scrie doar când chiar se reînnoiește', () => {
  const abonamentStripe = {
    current_period_end: 1800000000,
    cancel_at_period_end: false,
    status: 'active',
  };

  it('firma cu acces dat de noi vede „Acces până pe", nu o promisiune', () => {
    aseaza();
    expect(screen.getByText(/Acces până pe 04 mai 2027/)).toBeInTheDocument();
    expect(screen.queryByText(/Se reînnoiește automat/)).not.toBeInTheDocument();
  });

  it('firma cu dosar la Stripe DAR fără abonament acolo — tot fără promisiune', () => {
    // Măsurat în bază: o firmă are `stripe_customer_id`, dar
    // `stripe_subscription_id` e gol. Stripe n-are ce reînnoi pentru ea.
    aseaza({ billing: facturare({ are_client_stripe: true, subscription: null }) });
    expect(screen.getByText(/Acces până pe 04 mai 2027/)).toBeInTheDocument();
    expect(screen.queryByText(/Se reînnoiește automat/)).not.toBeInTheDocument();
    expect(screen.queryByText(/poți anula oricând/)).not.toBeInTheDocument();
  });

  it('firma cu abonament VIU la Stripe — abia atunci se promite reînnoirea', () => {
    aseaza({
      billing: facturare({ are_client_stripe: true, subscription: abonamentStripe }),
    });
    expect(screen.getByText(/Se reînnoiește automat pe 04 mai 2027/)).toBeInTheDocument();
    expect(screen.getByText(/poți anula oricând/)).toBeInTheDocument();
  });

  it('abonamentul anulat spune că se anulează, nu că se reînnoiește', () => {
    aseaza({
      billing: facturare({
        are_client_stripe: true,
        subscription: { ...abonamentStripe, cancel_at_period_end: true },
      }),
    });
    expect(screen.getByText(/Se anulează pe 04 mai 2027/)).toBeInTheDocument();
  });
});

describe('când întrebarea despre Stripe pică de tot', () => {
  it('🟥 eroarea nu devine adevăr: nu se afirmă că firma n-are card', () => {
    /* Cazul care doare cel mai tare: `billing-overview` cade (Stripe picat,
       cheie schimbată, funcţie nepublicată). `isLoading` ajunge `false`, `data`
       rămâne gol — iar ramura „firmă fără dosar" s-ar aprinde PERMANENT. Un
       client care plăteşte cu cardul ar citi la nesfârşit că abonamentul i l-am
       dat noi gratis. */
    aseaza({ aEsuat: true });
    expect(screen.queryByText(/activat de echipa Primkron/)).not.toBeInTheDocument();
    expect(screen.getByText(/Nu am putut afla acum starea abonamentului/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument();
  });

  it('nu trimite un abonat Stripe să-şi cumpere al doilea abonament pe site', () => {
    aseaza({ aEsuat: true, sub: abonament({ state: 'suspended', daysRemaining: 2 }) });
    expect(
      screen.queryByRole('link', { name: /Plătește pe primkron\.ro/ })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reînnoiește' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reînnoiește' })).not.toBeInTheDocument();
  });
});

describe('administratorul Primkron', () => {
  it('nu e trimis să-şi scrie sieşi pentru prelungire', () => {
    /* Contul de administrare n-are rând de abonament şi n-are dosar la Stripe,
       deci cădea pe ramura „firmă fără dosar" şi citea „scrie-ne la
       office@primkron.ro" — adică nouă. */
    aseaza({
      rol: 'saas_admin',
      sub: abonament({
        planCode: 'saas_admin',
        planName: 'SaaS Admin',
        expiresAt: null,
        daysRemaining: null,
      }),
    });
    expect(screen.queryByText(/activat de echipa Primkron/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Vrei alt plan/)).not.toBeInTheDocument();
    expect(screen.getByText(/Accesul vine din rol/)).toBeInTheDocument();
    expect(screen.getByText('Acces administrativ')).toBeInTheDocument();
  });
});

describe('agentul', () => {
  it('nu vede nici butonul, nici explicaţiile despre bani', () => {
    aseaza({ rol: 'agent', billing: facturare({ are_client_stripe: true }) });
    expect(
      screen.queryByRole('button', { name: 'Gestionează abonamentul' })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Vrei alt plan/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Facturi' })).not.toBeInTheDocument();
    // Dar starea planului o vede — e informaţie, nu buton.
    expect(screen.getByText('Platinum')).toBeInTheDocument();
  });
});
