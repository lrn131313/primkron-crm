import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KpiTrendCard } from '../KpiTrendCard';

describe('KpiTrendCard', () => {
  it('renders label, value, and positive delta in green', () => {
    render(
      <KpiTrendCard
        label="Venit (12 luni)"
        value="€124,500"
        deltaPct={12}
        sparkline={[10, 12, 15, 18, 22, 25, 28]}
      />
    );
    expect(screen.getByText('Venit (12 luni)')).toBeInTheDocument();
    expect(screen.getByText('€124,500')).toBeInTheDocument();
    const delta = screen.getByText(/↑\s*12%/);
    expect(delta).toBeInTheDocument();
    expect(delta.className).toMatch(/text-green/);
  });

  it('renders negative delta in red with down arrow', () => {
    render(
      <KpiTrendCard
        label="Discount mediu"
        value="4.8%"
        deltaPct={-2}
        sparkline={[5, 5, 5, 4, 4, 4, 5]}
      />
    );
    const delta = screen.getByText(/↓\s*2%/);
    expect(delta.className).toMatch(/text-red/);
  });

  it('renders no delta indicator when deltaPct is null', () => {
    render(<KpiTrendCard label="Venit" value="€0" deltaPct={null} sparkline={[]} />);
    expect(screen.queryByText(/[↑↓]/)).not.toBeInTheDocument();
  });
});
