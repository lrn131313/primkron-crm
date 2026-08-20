import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminKPIStrip } from '../AdminKPIStrip';

const STATS = {
  totalDealerships: 12,
  activeDealerships: 9,
  trialDealerships: 3,
  totalUsers: 47,
  totalCars: 138,
  mrrCents: null,
  newDealershipsThisMonth: 2,
  alertCounts: {
    emailsBounced: 3,
    trialExpiringSoon: 1,
    pendingApproval: 2,
    templatesPending: 0,
    invoicesFailed: 0,
    supportNewTickets: 4,
  },
};

describe('AdminKPIStrip', () => {
  it('renders 6 KPI cards', () => {
    render(<AdminKPIStrip stats={STATS} />);
    expect(screen.getByText('12')).toBeInTheDocument(); // Dealeri
    expect(screen.getByText('9')).toBeInTheDocument(); // Activi
    expect(screen.getByText('3')).toBeInTheDocument(); // Trial
    expect(screen.getByText('47')).toBeInTheDocument(); // Users
    // MRR placeholder when null
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows alert count card with total of all 5 alert types', () => {
    render(<AdminKPIStrip stats={STATS} />);
    // 3 + 1 + 2 + 0 + 4 = 10 (incl. supportNewTickets)
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  /* 🟥 Cifra din capul paginii era o sumă scrisă de mână peste cinci feluri de
     alarmă. Când a apărut al şaselea, arăta 1 în loc de 2 — şi nimic nu se
     plângea. Proba numără câte feluri EXISTĂ, nu câte au fost enumerate. */
  it('🟥 „Atenție" adună TOATE felurile de alarmă, nu o listă scrisă de mână', () => {
    const alertCounts = {
      emailsBounced: 1,
      trialExpiringSoon: 1,
      pendingApproval: 1,
      templatesPending: 1,
      invoicesFailed: 1,
      supportNewTickets: 1,
    };
    render(<AdminKPIStrip stats={{ ...STATS, alertCounts }} />);
    const cate = Object.keys(alertCounts).length;
    expect(screen.getByText(String(cate))).toBeInTheDocument();
  });
});
