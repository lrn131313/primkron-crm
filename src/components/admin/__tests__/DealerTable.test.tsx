import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { AdminDealerRow } from '@/hooks/useAdminData';
import { DealerTable } from '../DealerTable';

const ROWS: AdminDealerRow[] = [
  {
    id: 'd1',
    company_name: 'Silver SRL',
    cui: 'RO99000001',
    email: 'a@b.c',
    is_active: true,
    status: 'active',
    email_status: 'valid',
    created_at: '2026-05-01T00:00:00Z',
    current_plan_code: 'basic',
    subscription_status: 'active',
    proba_data_de_noi: false,
    period_end: null,
    users_count: 3,
    cars_count: 12,
  },
];

const zile = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

/** Acelaşi rând, dar cu un plan dat de noi din panou. */
const cuProba = (period_end: string): AdminDealerRow[] => [
  { ...ROWS[0], proba_data_de_noi: true, period_end },
];

const deseneaza = (rows: AdminDealerRow[]) =>
  render(
    <MemoryRouter>
      <DealerTable
        rows={rows}
        loading={false}
        onSortChange={() => {}}
        sortBy="created_at"
        sortDir="desc"
      />
    </MemoryRouter>
  );

/**
 * Semnul „Manual" şi cât mai are proba.
 *
 * Owner, 21 aug 2026: „cumva sa apara in dashboard care au primit plan manual
 * (daca au platit dupa pe site sa nu mai apara ca manual)".
 *
 * Partea a doua se rezolvă în BAZĂ, nu pe ecran: când omul plăteşte, baza mută
 * `motiv` de pe „acordat" pe „plata", iar rândul soseşte aici cu
 * `proba_data_de_noi = false`. Nimeni nu şterge nimic cu mâna.
 */
describe('DealerTable — planul dat de noi', () => {
  it('🟥 arată „Manual" şi cât mai are proba', () => {
    deseneaza(cuProba(zile(3)));
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByText('expiră în 3 zile')).toBeInTheDocument();
  });

  it('ultima zi se scrie omeneşte, nu „în 1 zile"', () => {
    deseneaza(cuProba(zile(0.5)));
    expect(screen.getByText('expiră mâine')).toBeInTheDocument();
  });

  it('o probă terminată spune „expirat", nu un număr negativ', () => {
    deseneaza(cuProba(zile(-2)));
    expect(screen.getByText('expirat')).toBeInTheDocument();
  });

  it('🟥 după ce plăteşte pe site, semnul dispare singur', () => {
    /* Rândul vine din bază cu `proba_data_de_noi = false` fiindcă motivul s-a
       mutat pe „plata". Ecranul nu ştie şi nu trebuie să ştie de plată. */
    deseneaza([{ ...ROWS[0], proba_data_de_noi: false, period_end: zile(3) }]);
    expect(screen.queryByText('Manual')).not.toBeInTheDocument();
    expect(screen.queryByText(/expiră/)).not.toBeInTheDocument();
  });

  it('un dealer plătitor obişnuit n-are niciun semn în plus', () => {
    deseneaza(ROWS);
    expect(screen.queryByText('Manual')).not.toBeInTheDocument();
  });
});

describe('DealerTable', () => {
  it('renders rows with company name and CUI', () => {
    render(
      <MemoryRouter>
        <DealerTable
          rows={ROWS}
          loading={false}
          onSortChange={() => {}}
          sortBy="created_at"
          sortDir="desc"
        />
      </MemoryRouter>
    );
    expect(screen.getByText('Silver SRL')).toBeInTheDocument();
    expect(screen.getByText('RO99000001')).toBeInTheDocument();
  });

  it('has Eye and MoreVertical row actions', () => {
    render(
      <MemoryRouter>
        <DealerTable
          rows={ROWS}
          loading={false}
          onSortChange={() => {}}
          sortBy="created_at"
          sortDir="desc"
        />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /vezi detalii/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mai multe acțiuni/i })).toBeInTheDocument();
  });
});
