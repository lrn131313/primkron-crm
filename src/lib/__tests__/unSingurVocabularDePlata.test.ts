import { describe, expect, it } from 'vitest';
import { SALE_PAYMENT_METHODS } from '@/features/sale-form/schema';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_OPTIONS,
  paymentMethodLabel,
} from '@/lib/paymentMethods';

// =============================================================================
// Un singur vocabular pentru „cum se plătește" (decizie owner, 7 aug 2026).
//
// Ce apără testele astea: până acum erau DOUĂ liste pentru aceeași întrebare —
// vânzarea oferea `financing / card / mixed`, contractul `credit_bancar /
// rate_dealer`. Se potriveau trei valori din șase, deci informația nu putea
// trece dintr-o parte în alta: „Credit bancar" copiat pe vânzare dădea o
// valoare pe care lista ei n-o avea, iar „Card" copiat pe contract lovea
// `CHECK`-ul cu 23514.
//
// De azi contractul semnat își dă metoda vânzării pe care o naște. Ca să fie
// posibil, cele două `CHECK`-uri din bază sunt IDENTICE:
//
//   sales_payment_method_check     |  cash, bank_transfer, leasing,
//   contracts_payment_method_check |  credit_bancar, rate_dealer,
//                                  |  financing, rate  (vechi, doar afișare)
//
// 🟥 Dacă adaugi o opțiune fără migrarea care lărgește AMBELE constrângeri,
// testul ăsta pică — și bine face. Exact așa a apărut bug-ul din 25 iul.
// =============================================================================

/** Valorile pe care le acceptă baza. Ținut la fel cu cele două CHECK-uri. */
const ACCEPTATE_DE_BAZA = [
  'cash',
  'bank_transfer',
  'leasing',
  'credit_bancar',
  'rate_dealer',
  // vechi: nu se pot alege, dar trebuie să se poată AFIȘA cu etichetă
  'financing',
  'rate',
] as const;

describe('un singur vocabular de plată', () => {
  it('vânzarea și documentul oferă exact aceleași opțiuni', () => {
    expect(SALE_PAYMENT_METHODS.map((o) => o.value)).toEqual(
      PAYMENT_METHOD_OPTIONS.map((o) => o.value)
    );
  });

  it('fiecare opțiune oferită e acceptată de bază', () => {
    for (const optiune of PAYMENT_METHOD_OPTIONS) {
      expect(ACCEPTATE_DE_BAZA).toContain(optiune.value);
    }
  });

  it('fiecare valoare acceptată de bază are etichetă în română', () => {
    for (const valoare of ACCEPTATE_DE_BAZA) {
      const eticheta = paymentMethodLabel(valoare);
      expect(eticheta).toBeTruthy();
      // Eticheta nu are voie să fie codul brut — asta ar însemna că trece prin
      // ramura „valoare necunoscută" și dealerul citește `credit_bancar`.
      expect(eticheta).not.toBe(valoare);
    }
  });

  it('valorile vechi se afișează, dar NU se pot alege', () => {
    const oferite = PAYMENT_METHOD_OPTIONS.map((o) => o.value) as readonly string[];
    for (const vechi of ['financing', 'rate']) {
      expect(oferite).not.toContain(vechi);
      expect(PAYMENT_METHOD_LABELS[vechi]).toBeTruthy();
    }
  });

  it('cele scoase de pe vânzare chiar au dispărut din listă', () => {
    // `card` și `mixed` erau doar pe vânzare; nu mai există nicăieri.
    const oferite = SALE_PAYMENT_METHODS.map((o) => o.value) as readonly string[];
    expect(oferite).not.toContain('card');
    expect(oferite).not.toContain('mixed');
    expect(ACCEPTATE_DE_BAZA as readonly string[]).not.toContain('card');
    expect(ACCEPTATE_DE_BAZA as readonly string[]).not.toContain('mixed');
  });

  it('o valoare necunoscută trece nemodificată, nu dispare', () => {
    // Dacă baza capătă cândva o valoare pe care codul n-o știe, dealerul
    // trebuie să vadă ceva, nu o rubrică goală.
    expect(paymentMethodLabel('ceva_nou')).toBe('ceva_nou');
    expect(paymentMethodLabel(null)).toBeNull();
  });
});
