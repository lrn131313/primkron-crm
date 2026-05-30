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
    users_count: 3,
    cars_count: 12,
  },
];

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
