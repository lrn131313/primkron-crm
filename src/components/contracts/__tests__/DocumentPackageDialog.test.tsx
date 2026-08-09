import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPackageDialog } from '../DocumentPackageDialog';

// =============================================================================
// Task 17 — the "no parent exists" dialog path: an annex was submitted but no
// active cvc_cadru parent matched. The contract is created TOGETHER with the
// annex. The triggering annex is locked checked; the other annexes default
// UNCHECKED (opt-in) — generating a doc never force-generates extra contracts
// (user 2026-06-16).
//
// 🟥 „Contract cadru" nu se mai poate DEBIFA (9 aug 2026).
//
// Până atunci, debifarea năştea o anexă de sine stătătoare, fără părinte —
// pentru cazul „contractul a fost semnat pe hârtie". Owner: „ştiu că unele anexe
// n-au contract, de acum nu se va mai putea." O anexă îşi ia numărul DE PE
// contract; fără părinte n-are nici măcar cum să se numească.
//
// Testele care descriau vechiul drum au plecat odată cu el — nu mai descriau
// nimic din ce face aplicaţia. În locul lor, cele de mai jos verifică
// dinadins că portiţa e ÎNCHISĂ: o bifă blocată, şi niciun drum spre confirmare
// fără maşină. Adevărata pază e în bază (`contracts_anexa_cere_parinte`).
//
// onConfirm primeşte acum DOAR selecţia — al doilea argument (`withParent`) a
// dispărut, fiindcă răspunsul e întotdeauna „da".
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

  it('🟥 „Contract cadru" e bifat şi BLOCAT — nu mai există anexă orfană', () => {
    renderDialog({ triggeringAnnex: 'pvr' });

    const parentBox = screen.getByRole('checkbox', { name: 'Contract cadru' });
    expect(parentBox).toBeDisabled();
    expect(parentBox).toHaveAttribute('data-state', 'checked');

    // Şi rămâne aşa şi dacă cineva încearcă să-l stingă.
    fireEvent.click(parentBox);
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

  it('🟥 explicaţia „doar anexa selectată" a plecat odată cu drumul', () => {
    // Textul rămas fără drum ar fi promis ceva ce aplicaţia nu mai face.
    renderDialog({ triggeringAnnex: 'pvr' });

    expect(
      screen.queryByText(
        'Anexele suplimentare necesită un contract cadru — se generează doar anexa selectată.'
      )
    ).toBeNull();
    // Celelalte anexe rămân opţionale, nu blocate.
    expect(screen.getByRole('checkbox', { name: 'Anexa 1 — Specificație' })).not.toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Anexa 2 — Acord GDPR' })).not.toBeDisabled();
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

  it('🟥 fără mașină nu mai există nicio cale spre confirmare', () => {
    // Ăsta e controlul negativ al portiţei închise: înainte, debifarea
    // contractului cadru deschidea butonul chiar fără mașină — şi năştea anexa
    // orfană. Acum nu mai există nicio bifă care să-l deschidă.
    const { onConfirm } = renderDialog({ triggeringAnnex: 'gdpr', hasCar: false });

    for (const box of screen.getAllByRole('checkbox')) {
      fireEvent.click(box);
    }

    expect(screen.getByRole('button', { name: 'Generează' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Generează' }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
