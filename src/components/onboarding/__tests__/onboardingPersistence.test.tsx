import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingStep2 } from '../OnboardingStep2';
import { OnboardingStepDocuments } from '../OnboardingStepDocuments';

// =============================================================================
// Persistence across step navigation (user 2026-07-04: "daca schimbi pasul de
// configurare, ramane salvat ce ai scris").
//
// OnboardingPage mounts/unmounts each step (`{currentStep === N && <Step/>}`),
// so a Back / stepper jump destroys the leaving step's react-hook-form
// instance. The fix: each step lifts its live values to the parent via
// `onValuesChange` on every edit, so the parent's `formData` is always current
// and re-seeds the step's `defaultValues` when it remounts. These tests pin
// BOTH halves of that contract: (1) typing lifts the latest values up;
// (2) mounting with defaultValues restores previously-typed values.
// =============================================================================

describe('OnboardingStepDocuments — persistence contract', () => {
  it('lifts the latest typed values to the parent on edit', async () => {
    const user = userEvent.setup();
    const onValuesChange = vi.fn();
    render(
      <OnboardingStepDocuments onNext={vi.fn()} onBack={vi.fn()} onValuesChange={onValuesChange} />
    );

    await user.type(screen.getByLabelText(/^Cont IBAN/i), 'RO49AAAA1B31007593840000');

    expect(onValuesChange).toHaveBeenCalled();
    expect(onValuesChange.mock.lastCall?.[0].bank_accounts[0].iban).toBe(
      'RO49AAAA1B31007593840000'
    );
  });

  it('restores previously-typed values from defaultValues on remount', () => {
    render(
      <OnboardingStepDocuments
        onNext={vi.fn()}
        onBack={vi.fn()}
        defaultValues={{
          bank_accounts: [
            {
              iban: 'RO49AAAA1B31007593840000',
              bank_name: 'Banca Transilvania',
              bank_branch: 'Sucursala Cluj-Napoca',
            },
          ],
          representative_name: 'Ion Popescu',
          representative_title: 'Administrator',
        }}
      />
    );

    expect(screen.getByLabelText(/^Cont IBAN/i)).toHaveValue('RO49AAAA1B31007593840000');
    expect(screen.getByLabelText(/Banca \*/i)).toHaveValue('Banca Transilvania');
    expect(screen.getByLabelText(/Nume complet/i)).toHaveValue('Ion Popescu');
    expect(screen.getByLabelText(/Funcție/i)).toHaveValue('Administrator');
  });

  // Al doilea cont trebuie să supraviețuiască la fel ca primul — el e motivul
  // pentru care pasul a devenit listă (2026-07-26).
  it('restaurează și al doilea cont, nu doar pe cel principal', () => {
    render(
      <OnboardingStepDocuments
        onNext={vi.fn()}
        onBack={vi.fn()}
        defaultValues={{
          bank_accounts: [
            { iban: 'RO61BTRLRONCRT0CQ7161901', bank_name: 'BT', bank_branch: '' },
            { iban: 'RO86RZBR0000060029080609', bank_name: 'Raiffeisen', bank_branch: '' },
          ],
          representative_name: 'Ion Popescu',
          representative_title: 'Administrator',
        }}
      />
    );

    expect(screen.getByLabelText(/^Cont IBAN/i)).toHaveValue('RO61BTRLRONCRT0CQ7161901');
    expect(screen.getByLabelText(/Al doilea cont IBAN/i)).toHaveValue('RO86RZBR0000060029080609');
  });
});

describe('OnboardingStep2 (profile) — persistence contract', () => {
  it('lifts the latest typed values to the parent on edit', async () => {
    const user = userEvent.setup();
    const onValuesChange = vi.fn();
    render(
      <OnboardingStep2 onComplete={vi.fn()} onBack={vi.fn()} onValuesChange={onValuesChange} />
    );

    await user.type(screen.getByLabelText(/Prenume/i), 'Ion');

    expect(onValuesChange).toHaveBeenCalled();
    expect(onValuesChange.mock.lastCall?.[0].first_name).toBe('Ion');
  });

  it('restores previously-typed values from defaultValues on remount', () => {
    render(
      <OnboardingStep2
        onComplete={vi.fn()}
        onBack={vi.fn()}
        defaultValues={{
          first_name: 'Ion',
          last_name: 'Popescu',
          position: 'Administrator',
          phone: '0721234567',
        }}
      />
    );

    expect(screen.getByLabelText(/Prenume/i)).toHaveValue('Ion');
    expect(screen.getByLabelText(/Nume de familie/i)).toHaveValue('Popescu');
    expect(screen.getByLabelText(/Funcție/i)).toHaveValue('Administrator');
    expect(screen.getByLabelText(/Telefon personal/i)).toHaveValue('0721234567');
  });
});
