import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BillingOverview } from '@/hooks/useBillingOverview';
import type { RandFacturaMea } from '@/hooks/useFacturileMeleDeAbonament';
import type { SubscriptionStatus } from '@/hooks/useSubscriptionStatus';

/**
 * Dealerul îşi vede propria factură de abonament.
 *
 * ## Ce se vedea
 *
 * Pe `Setări → Plan & Facturare` scria „Facturi", dar tabelul arăta ce ştie
 * STRIPE: chitanţe de plată cu cardul. Actul FISCAL — cel cu numărul din serie,
 * cel pe care îl cere contabilul — nu apărea nicăieri în aplicaţie.
 *
 * Cauza: factura de abonament e scrisă pe firma PRIMKRON ca emitent, iar regula
 * de acces a facturilor cere ca firma de pe rând să fie a ta. Comparaţie:
 * factura de la curent e a ta, dar stă în dosarul furnizorului, iar dosarul e
 * încuiat.
 *
 * ## Ce ţine proba
 *
 * Că tabelul de facturi arată ACTELE, cu numărul lor, şi că fiecare rând duce
 * la foaia tipăribilă. Că un storno nu cere bani. Că o întrebare picată nu se
 * citeşte „n-ai facturi". Şi că agentul nici măcar nu întreabă baza.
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

import { MemoryRouter } from 'react-router-dom';
import PlanSection from '../PlanSection';

const ABONAMENT: SubscriptionStatus = {
  state: 'active',
  planCode: 'enterprise',
  planName: 'Enterprise',
  daysRemaining: 20,
  expiresAt: '2026-09-11T00:00:00Z',
  isActive: true,
  seats: { kind: 'unlimited' },
};

const FACTURARE: BillingOverview = {
  payment_method: null,
  subscription: null,
  are_client_stripe: false,
  invoices: [],
};

function factura(peste: Partial<RandFacturaMea> = {}): RandFacturaMea {
  return {
    invoice_id: 'f-1',
    numar: 'PK-2026-0007',
    tip: 'standard',
    emisa_la: '2026-08-11',
    scadenta: '2026-08-16',
    platita: true,
    total_ron: 628.0,
    link_de_plata: null,
    storno_pentru: null,
    ...peste,
  };
}

function aseaza({
  rol = 'owner',
  facturi = [] as RandFacturaMea[],
  seIncarca = false,
  aEsuat = false,
} = {}) {
  mockAuth.mockReturnValue({ role: rol });
  mockSub.mockReturnValue({ data: ABONAMENT, isLoading: false });
  mockPlanuri.mockReturnValue({ data: [] });
  mockBilling.mockReturnValue({
    data: FACTURARE,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  /* 🟥 Păpuşa dă `isPending`, nu `isLoading` — starea pe care o citeşte
     ecranul. Prima versiune dădea `isLoading`, iar proba „întrebarea picată nu
     se citeşte «n-ai facturi»" se uita în oglindă: verifica o stare pe care
     cârligul adevărat n-o produce mereu. O întrebare pusă pe pauză (fără
     reţea) are `isPending: true` şi `isLoading: false`. */
  mockFacturi.mockReturnValue({
    data: seIncarca || aEsuat ? undefined : facturi,
    isPending: seIncarca,
    isError: aEsuat,
    refetch: vi.fn(),
  });
  render(
    <MemoryRouter>
      <PlanSection />
    </MemoryRouter>
  );
}

beforeEach(() => vi.clearAllMocks());

describe('patronul îşi vede actele', () => {
  it('🟥 factura apare cu NUMĂRUL ei fiscal, nu doar cu o dată', () => {
    aseaza({ facturi: [factura()] });
    expect(screen.getByText('PK-2026-0007')).toBeInTheDocument();
  });

  it('suma e în lei, cu două zecimale — nu în bănuţi şi nu în euro', () => {
    aseaza({ facturi: [factura({ total_ron: 628 })] });
    expect(screen.getByText(/628,00 lei/)).toBeInTheDocument();
  });

  it('rândul duce la foaia tipăribilă a FACTURII ALEIA', () => {
    aseaza({ facturi: [factura({ invoice_id: 'abc-123' })] });
    expect(screen.getByRole('link', { name: /Vezi/ })).toHaveAttribute(
      'href',
      '/setari/plan/facturi/abc-123'
    );
  });
});

describe('butonul de plată apare doar când chiar e ceva de plătit', () => {
  it('factura neachitată cu pagină de plată → „Plătește"', () => {
    aseaza({
      facturi: [factura({ platita: false, link_de_plata: 'https://pay.stripe.com/x' })],
    });
    expect(screen.getByRole('link', { name: /Plătește/ })).toHaveAttribute(
      'href',
      'https://pay.stripe.com/x'
    );
  });

  it('factura achitată nu mai cere bani', () => {
    aseaza({ facturi: [factura({ platita: true, link_de_plata: 'https://pay.stripe.com/x' })] });
    expect(screen.queryByRole('link', { name: /Plătește/ })).not.toBeInTheDocument();
  });

  it('🟥 neachitată DAR fără pagină de plată nu arată un buton care duce nicăieri', () => {
    /* Firma cu planul dat din panou n-are dosar la Stripe. Un buton „Plătește"
       fără adresă ar fi o uşă zugrăvită pe perete. */
    aseaza({ facturi: [factura({ platita: false, link_de_plata: null })] });
    expect(screen.queryByRole('link', { name: /Plătește/ })).not.toBeInTheDocument();
  });
});

describe('storno-ul nu e o factură de plătit', () => {
  const storno = factura({
    invoice_id: 'f-2',
    numar: 'PK-2026-0008',
    tip: 'storno',
    scadenta: null,
    platita: false,
    total_ron: -628,
    storno_pentru: 'f-1',
  });

  it('e etichetat ca storno, nu ca „de plătit"', () => {
    aseaza({ facturi: [storno] });
    expect(screen.getByText('Storno')).toBeInTheDocument();
    expect(screen.queryByText('De plătit')).not.toBeInTheDocument();
  });

  it('🟥 nu i se cere plata pe o hârtie care anulează o plată', () => {
    aseaza({ facturi: [{ ...storno, link_de_plata: 'https://pay.stripe.com/x' }] });
    expect(screen.queryByRole('link', { name: /Plătește/ })).not.toBeInTheDocument();
  });
});

describe('când nu ştim, nu afirmăm', () => {
  it('🟥 întrebarea picată NU se citeşte „n-ai nicio factură"', () => {
    aseaza({ aEsuat: true });
    expect(screen.queryByText(/Nicio factură încă/)).not.toBeInTheDocument();
    expect(screen.getByText(/Nu am putut încărca facturile acum/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Încearcă din nou' })).toBeInTheDocument();
  });

  it('🟥 întrebarea pusă pe PAUZĂ nu se citeşte „n-ai facturi"', () => {
    /* Fără reţea, `isPending` e adevărat dar `isLoading` e fals. Ecranul cădea
       pe ramura din urmă şi scria „Nicio factură încă". */
    aseaza({ seIncarca: true });
    expect(screen.queryByText(/Nicio factură încă/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nu am putut încărca/)).not.toBeInTheDocument();
  });

  it('firma fără nicio factură primeşte un răspuns, nu un tabel gol', () => {
    aseaza({ facturi: [] });
    expect(screen.getByText(/Nicio factură încă/)).toBeInTheDocument();
  });
});

describe('agentul', () => {
  it('🟥 nu vede rubrica şi nici măcar nu întreabă baza', () => {
    aseaza({ rol: 'agent', facturi: [factura()] });
    expect(screen.queryByRole('heading', { name: 'Facturi' })).not.toBeInTheDocument();
    /* Baza l-ar refuza oricum (42501). Cârligul primeşte `false`, deci nu se
       trimite o cerere despre care se ştie dinainte că e refuzată. */
    expect(mockFacturi).toHaveBeenCalledWith(false);
  });
});
