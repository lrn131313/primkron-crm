import { render, screen } from '@testing-library/react';
import { Euro } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { KpiSnapshotCard } from '../KpiSnapshotCard';

describe('KpiSnapshotCard', () => {
  it('renders label, value, and icon', () => {
    render(
      <KpiSnapshotCard
        icon={Euro}
        iconBg="bg-blue-100"
        iconColor="text-blue-700"
        value="€124,500"
        label="Venit luna asta"
      />
    );
    expect(screen.getByText('€124,500')).toBeInTheDocument();
    expect(screen.getByText('Venit luna asta')).toBeInTheDocument();
  });

  it('accepts a numeric value and renders as-is', () => {
    render(
      <KpiSnapshotCard
        icon={Euro}
        iconBg="bg-amber-100"
        iconColor="text-amber-700"
        value={42}
        label="Deal-uri"
      />
    );
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('renders numeric zero (not falsy-culled)', () => {
    render(
      <KpiSnapshotCard
        icon={Euro}
        iconBg="bg-slate-100"
        iconColor="text-slate-700"
        value={0}
        label="Restanțe"
      />
    );
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
