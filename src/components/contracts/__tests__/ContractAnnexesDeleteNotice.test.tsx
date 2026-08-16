import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ContractAnnexSummary } from '@/hooks/useContracts';
import { ContractAnnexesDeleteNotice } from '../ContractAnnexesDeleteNotice';

// =============================================================================
// 🟥 Ce afirmă testul ăsta s-a INVERSAT pe 17 aug 2026, pentru că s-a inversat
// ce face baza.
//
// Vechea regulă: legătura părinte→anexă era `ON DELETE SET NULL`, documentul se
// arunca la coş, iar anexele „supravieţuiau ca documente de sine stătătoare".
//
// Măsurat: ştergerea ADEVĂRATĂ a documentului pica exact din cauza asta —
// anexa rămânea fără părinte, iar `contracts_anexa_cere_parinte` (o regulă din
// bază) spune că o anexă TREBUIE să aibă părinte. Adică baza însăşi zicea că o
// anexă orfană nu e un document valid.
//
// Deci cheia străină a trecut pe CASCADE, iar fereastra trebuie să spună
// adevărul nou: anexele pleacă odată cu documentul.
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

    expect(screen.getByText('Anexele lui pleacă odată cu el:')).toBeInTheDocument();

    const specLink = screen.getByRole('link', {
      name: /Anexa 1 — Specificație autoturism — DOC-2026-0002/,
    });
    expect(specLink).toHaveAttribute('href', '/documente/annex-1');
    expect(specLink).toHaveAttribute('target', '_blank');

    expect(
      screen.getByRole('link', { name: /Acord prelucrare date \(GDPR\) — DOC-2026-0003/ })
    ).toHaveAttribute('href', '/documente/annex-2');
  });

  it('spune limpede că anexele SE ȘTERG odată cu documentul (FK CASCADE)', () => {
    render(<ContractAnnexesDeleteNotice annexes={ANNEXES} />);

    expect(screen.getByText(/se șterge odată cu el/)).toBeInTheDocument();
    expect(screen.getByText(/nu poate exista fără el/)).toBeInTheDocument();
  });

  it('nu mai promite nicăieri că anexele supraviețuiesc', () => {
    // Controlul negativ al schimbării: dacă textul vechi se strecoară înapoi,
    // fereastra ar promite exact opusul a ce face baza.
    const { container } = render(<ContractAnnexesDeleteNotice annexes={ANNEXES} />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/nu vor fi șterse/i);
    expect(text).not.toMatch(/de sine stătătoare/i);
    expect(text).not.toMatch(/devin independente/i);
  });
});
