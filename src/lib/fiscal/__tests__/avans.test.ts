import { describe, expect, it } from 'vitest';
import { avansNestornat, type FacturaDeAvans, poateEmiteFacturaFinala } from '../avans';

/**
 * Paza care ţine ordinea: întâi stornul facturii de avans, apoi factura finală.
 *
 * Owner a ales două butoane separate, ca să aibă control (9 aug 2026). Preţul
 * controlului e că pasul 1 se poate uita — iar atunci clientul primeşte două
 * facturi pentru aceiaşi bani. Testele de aici sunt plasa pentru ziua aia.
 *
 * Modelul vechi — o singură factură finală, cu avansul stornat ca LINIE, şi
 * două cursuri — a fost demolat. Testele lui au plecat odată cu el: nu mai
 * descriau nimic din ce face aplicaţia.
 */

function avans(peste: Partial<FacturaDeAvans> = {}): FacturaDeAvans {
  return {
    id: 'a1',
    invoice_number: 'PKR-2026-0007',
    total_with_vat: 12100,
    stornata: false,
    ...peste,
  };
}

describe('poateEmiteFacturaFinala', () => {
  it('fără niciun avans, se poate emite', () => {
    expect(poateEmiteFacturaFinala([])).toEqual({
      sePoate: true,
      deStornatIntai: [],
      motiv: null,
    });
  });

  it('🟥 cu un avans NESTORNAT, opreşte şi spune care', () => {
    const verdict = poateEmiteFacturaFinala([avans()]);

    expect(verdict.sePoate).toBe(false);
    expect(verdict.deStornatIntai).toHaveLength(1);
    // Numărul facturii, nu un id — omul trebuie să ştie ce să caute.
    expect(verdict.motiv).toContain('PKR-2026-0007');
    expect(verdict.motiv).toContain('de două ori');
  });

  it('după storno, drumul se deschide', () => {
    expect(poateEmiteFacturaFinala([avans({ stornata: true })]).sePoate).toBe(true);
  });

  it('le numeşte pe TOATE cele nestornate, nu doar prima', () => {
    // Se pot lua mai multe avansuri pe acelaşi dosar. Dacă mesajul ar pomeni
    // doar una, omul o stornează, reîncearcă şi e oprit din nou — fără să
    // înţeleagă de ce.
    const verdict = poateEmiteFacturaFinala([
      avans({ id: 'a1', invoice_number: 'PKR-2026-0007' }),
      avans({ id: 'a2', invoice_number: 'PKR-2026-0011' }),
    ]);

    expect(verdict.sePoate).toBe(false);
    expect(verdict.motiv).toContain('PKR-2026-0007');
    expect(verdict.motiv).toContain('PKR-2026-0011');
  });

  it('amestecul stornat + nestornat opreşte, dar cere doar ce lipseşte', () => {
    const verdict = poateEmiteFacturaFinala([
      avans({ id: 'a1', invoice_number: 'PKR-2026-0007', stornata: true }),
      avans({ id: 'a2', invoice_number: 'PKR-2026-0011', stornata: false }),
    ]);

    expect(verdict.sePoate).toBe(false);
    expect(verdict.deStornatIntai.map((a) => a.invoice_number)).toEqual(['PKR-2026-0011']);
    expect(verdict.motiv).not.toContain('PKR-2026-0007');
  });

  it('vorbeşte la singular pentru una, la plural pentru mai multe', () => {
    expect(poateEmiteFacturaFinala([avans()]).motiv).toMatch(/Stornează întâi factura de avans/);
    expect(poateEmiteFacturaFinala([avans({ id: 'a1' }), avans({ id: 'a2' })]).motiv).toMatch(
      /Stornează întâi facturile de avans/
    );
  });
});

describe('avansNestornat', () => {
  it('adună doar ce n-a fost stornat', () => {
    const suma = avansNestornat([
      avans({ id: 'a1', total_with_vat: 12100, stornata: true }),
      avans({ id: 'a2', total_with_vat: 6050, stornata: false }),
    ]);
    expect(suma).toBe(6050);
  });

  it('un avans stornat nu se numără — el nu mai există fiscal', () => {
    expect(avansNestornat([avans({ stornata: true })])).toBe(0);
  });

  it('rotunjeşte la bani, nu lasă cozi de virgulă', () => {
    const suma = avansNestornat([
      avans({ id: 'a1', total_with_vat: 33.333 }),
      avans({ id: 'a2', total_with_vat: 33.333 }),
    ]);
    expect(suma).toBe(66.67);
  });

  it('fără avansuri, zero', () => {
    expect(avansNestornat([])).toBe(0);
  });
});
