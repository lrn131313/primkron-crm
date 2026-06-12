import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPackageDialog } from '../DocumentPackageDialog';

// =============================================================================
// Task 17 — the "no parent exists" dialog path: an annex was submitted but no
// active cvc_cadru parent matched, so the full package is proposed instead.
// Contract cadru = mandatory (checked + disabled); the triggering annex is
// locked checked; the other two annexes are pre-checked but optional.
// =============================================================================

function renderDialog(overrides: Partial<Parameters<typeof DocumentPackageDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <DocumentPackageDialog
      open
      triggeringAnnex="pvr"
      isPending={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...overrides}
    />
  );
  return { onConfirm, onCancel };
}

describe('DocumentPackageDialog', () => {
  it('shows the no-parent message and all 4 package rows', () => {
    renderDialog();

    expect(
      screen.getByText(/Nu există un contract cadru pentru acest client și această mașină/)
    ).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(4);
    expect(screen.getByText('Contract cadru')).toBeInTheDocument();
    expect(screen.getByText('Anexa 1 — Specificație')).toBeInTheDocument();
    expect(screen.getByText('Anexa 2 — Acord GDPR')).toBeInTheDocument();
    expect(screen.getByText('Anexa 3 — PV Predare-Primire')).toBeInTheDocument();
  });

  it('locks the parent checkbox and the triggering annex (checked + disabled)', () => {
    renderDialog({ triggeringAnnex: 'pvr' });

    const parentBox = screen.getByRole('checkbox', { name: 'Contract cadru' });
    expect(parentBox).toBeDisabled();
    expect(parentBox).toHaveAttribute('data-state', 'checked');

    const triggeringBox = screen.getByRole('checkbox', { name: 'Anexa 3 — PV Predare-Primire' });
    expect(triggeringBox).toBeDisabled();
    expect(triggeringBox).toHaveAttribute('data-state', 'checked');

    // The other two annexes are pre-checked but NOT locked.
    const specBox = screen.getByRole('checkbox', { name: 'Anexa 1 — Specificație' });
    expect(specBox).not.toBeDisabled();
    expect(specBox).toHaveAttribute('data-state', 'checked');
  });

  it('confirm passes the selection with the triggering annex forced ON', () => {
    const { onConfirm } = renderDialog({ triggeringAnnex: 'anexa_spec' });

    // Deselect the GDPR annex, keep PV.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Anexa 2 — Acord GDPR' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generează pachetul' }));

    expect(onConfirm).toHaveBeenCalledWith({ anexa_spec: true, gdpr: false, pvr: true });
  });

  it('cancel returns to the form without confirming', () => {
    const { onConfirm, onCancel } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Înapoi la formular' }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('disables both actions while the package is being created', () => {
    renderDialog({ isPending: true });

    expect(screen.getByRole('button', { name: /Generează pachetul/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Înapoi la formular' })).toBeDisabled();
  });
});
