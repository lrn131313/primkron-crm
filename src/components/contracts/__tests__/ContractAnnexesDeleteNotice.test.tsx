import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ContractAnnexSummary } from '@/hooks/useContracts';
import { ContractAnnexesDeleteNotice } from '../ContractAnnexesDeleteNotice';

// =============================================================================
// Task 17 step 5bis — delete-impact: deleting a contract WITH annexes must
// list them and SAY they survive (FK is ON DELETE SET NULL).
// =============================================================================

const ANNEXES: ContractAnnexSummary[] = [
  {
    id: 'annex-1',
    document_type: 'anexa_spec',
    contract_number: 'DOC-2026-0002',
    status: 'draft',
  },
  { id: 'annex-2', document_type: 'gdpr', contract_number: 'DOC-2026-0003', status: 'signed' },
];

describe('ContractAnnexesDeleteNotice', () => {
  it('renders nothing when the contract has no annexes', () => {
    const { container } = render(<ContractAnnexesDeleteNotice annexes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists every annex with type label + number as a new-tab link', () => {
    render(<ContractAnnexesDeleteNotice annexes={ANNEXES} />);

    expect(screen.getByText('Anexe legate care devin independente:')).toBeInTheDocument();

    const specLink = screen.getByRole('link', {
      name: /Anexa 1 — Specificație autoturism — DOC-2026-0002/,
    });
    expect(specLink).toHaveAttribute('href', '/documente/annex-1');
    expect(specLink).toHaveAttribute('target', '_blank');

    expect(
      screen.getByRole('link', { name: /Acord prelucrare date \(GDPR\) — DOC-2026-0003/ })
    ).toHaveAttribute('href', '/documente/annex-2');
  });

  it('states explicitly that the annexes SURVIVE the delete (FK SET NULL)', () => {
    render(<ContractAnnexesDeleteNotice annexes={ANNEXES} />);

    expect(screen.getByText(/Anexele nu vor fi șterse/)).toBeInTheDocument();
    expect(screen.getByText(/rămân documente de sine stătătoare/)).toBeInTheDocument();
  });
});
