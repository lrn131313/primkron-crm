import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminAlertsColumn } from '../AdminAlertsColumn';

describe('AdminAlertsColumn', () => {
  it('renders 4 live cards + 2 reserved slots with badges', () => {
    render(
      <AdminAlertsColumn
        counts={{
          emailsBounced: 3,
          trialExpiringSoon: 1,
          pendingApproval: 2,
          templatesPending: 0,
        }}
      />
    );
    expect(screen.getByText(/3 emails respinse/i)).toBeInTheDocument();
    expect(screen.getByText(/1 trial expir/i)).toBeInTheDocument();
    expect(screen.getByText(/2 dealeri în așteptare/i)).toBeInTheDocument();
    expect(screen.getByText(/Plăți eșuate/i)).toBeInTheDocument();
    expect(screen.getByText(/Mesaje suport noi/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Soon|Phase 2/i).length).toBe(2);
  });

  it('hides cards with zero count (except reserved slots)', () => {
    render(
      <AdminAlertsColumn
        counts={{
          emailsBounced: 0,
          trialExpiringSoon: 0,
          pendingApproval: 0,
          templatesPending: 0,
        }}
      />
    );
    expect(screen.queryByText(/emails respinse/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/trial expir/i)).not.toBeInTheDocument();
    // reserved still visible
    expect(screen.getByText(/Plăți eșuate/i)).toBeInTheDocument();
  });

  it('calls onCardClick with category when clicked', () => {
    const onCardClick = vi.fn();
    render(
      <AdminAlertsColumn
        counts={{
          emailsBounced: 1,
          trialExpiringSoon: 0,
          pendingApproval: 0,
          templatesPending: 0,
        }}
        onCardClick={onCardClick}
      />
    );
    screen
      .getByText(/1 emails respinse/i)
      .closest('button')
      ?.click();
    expect(onCardClick).toHaveBeenCalledWith('emailsBounced');
  });
});
