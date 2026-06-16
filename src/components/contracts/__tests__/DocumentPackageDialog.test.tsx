import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPackageDialog } from '../DocumentPackageDialog';

// =============================================================================
// Task 17 — the "no parent exists" dialog path: an annex was submitted but no
// active cvc_cadru parent matched, so the parent + the annex are created.
// Contract cadru = mandatory (checked + disabled); the triggering annex is
// locked checked; the other annexes default UNCHECKED (opt-in) — generating a
// doc never force-generates extra contracts (user 2026-06-16).
// =============================================================================

function renderDialog(overrides: Partial<Parameters<typeof DocumentPackageDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <DocumentPackageDialog
      open
      triggeringAnnex="pvr"
      hasCar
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

    // The other annexes default UNCHECKED (opt-in) and are NOT locked.
    const specBox = screen.getByRole('checkbox', { name: 'Anexa 1 — Specificație' });
    expect(specBox).not.toBeDisabled();
    expect(specBox).toHaveAttribute('data-state', 'unchecked');
  });

  it('defaults to only the triggering annex; opt-in adds others', () => {
    const { onConfirm } = renderDialog({ triggeringAnnex: 'anexa_spec' });

    // Others start unchecked — opt INTO the PV annex, leave GDPR off.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Anexa 3 — PV Predare-Primire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Generează' }));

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

    expect(screen.getByRole('button', { name: /Generează/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Înapoi la formular' })).toBeDisabled();
  });

  it('without a car (gdpr trigger): generic copy, inline hint, confirm disabled', () => {
    // Review fix: the cvc_cadru parent REQUIRES a car — instead of letting
    // the package fail with a confusing error toast, the confirm is blocked
    // until the user picks a car in the form.
    const { onConfirm } = renderDialog({ triggeringAnnex: 'gdpr', hasCar: false });

    // Copy drops „și această mașină" when no car is selected.
    expect(
      screen.getByText(
        'Nu există un contract cadru pentru acest client. Se va crea acum, împreună cu anexa.'
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText('Selectează o mașină în formular — contractul cadru o cere.')
    ).toBeInTheDocument();

    const confirmButton = screen.getByRole('button', { name: 'Generează' });
    expect(confirmButton).toBeDisabled();
    fireEvent.click(confirmButton);
    expect(onConfirm).not.toHaveBeenCalled();

    // The way back stays open.
    expect(screen.getByRole('button', { name: 'Înapoi la formular' })).not.toBeDisabled();
  });
});
