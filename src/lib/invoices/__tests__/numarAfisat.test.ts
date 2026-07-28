import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETICHETA_FARA_NUMAR, numarAfisat } from '@/lib/invoices/numarFactura';

describe('numarAfisat', () => {
  it('substituenţii nu se tipăresc niciodată', () => {
    // Cele două forme reale din bază: 17 rânduri DRAFT-<uuid> puse de
    // `auto_generate_deal_drafts` ca să satisfacă NOT NULL, plus un TEST-LIVE-
    // rămas dintr-un flux de test.
    expect(numarAfisat('DRAFT-aa2a5d2a-2ba7-4870-9084-ef8c0fde9f74')).toBe(ETICHETA_FARA_NUMAR);
    expect(numarAfisat('TEST-LIVE-d9885181-3c0b-472b-8a70-eb69d962bf22')).toBe(ETICHETA_FARA_NUMAR);
  });

  it('numerele reale trec neatinse', () => {
    expect(numarAfisat('PKR-2026-0001')).toBe('PKR-2026-0001');
    expect(numarAfisat('  PKR-2026-0002  ')).toBe('PKR-2026-0002');
  });

  it('lipsa numărului dă aceeaşi etichetă ca substituentul', () => {
    // Pe ecran, „n-are număr" şi „are unul de umplutură" sunt aceeaşi stare:
    // factura nu a fost emisă. Distincţia contează doar la validare (BR-02 vs
    // BR-RO-010), unde `esteNumarProvizoriu` o păstrează.
    for (const gol of [null, undefined, '', '   ']) {
      expect(numarAfisat(gol)).toBe(ETICHETA_FARA_NUMAR);
    }
  });

  it('nu confundă un prefix asemănător cu un substituent', () => {
    expect(numarAfisat('DRAFTURI2026')).toBe('DRAFTURI2026');
    expect(numarAfisat('REDRAFT-2026-0001')).toBe('REDRAFT-2026-0001');
  });
});

describe('consumatorii nu mai tipăresc numărul brut', () => {
  const fara_comentarii = (cale: string) =>
    readFileSync(join(process.cwd(), cale), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('lista, cardurile mobile şi exportul CSV trec prin modul', () => {
    for (const [cale, asteptat] of [
      ['src/pages/invoices/InvoicesPage.tsx', /areNumarFiscal\(invoice\.invoice_number\)/],
      ['src/components/invoices/InvoicesMobileCards.tsx', /numarAfisat\(invoice\.invoice_number\)/],
      ['src/lib/exportInvoicesCsv.ts', /numarAfisat\(i\.invoice_number\)/],
    ] as const) {
      expect(fara_comentarii(cale)).toMatch(asteptat);
    }
  });

  it('titlul paginii de detaliu nu mai interpolează numărul necondiţionat', () => {
    // Bug-ul era „Factura #{invoice.invoice_number}" — 41 de caractere de
    // substituent prezentate ca număr, pe aceeaşi pagină care avertiza lateral
    // că numărul e provizoriu.
    const sursa = fara_comentarii('src/pages/invoices/InvoiceDetailPage.tsx');
    expect(sursa).not.toMatch(/Factura #\{invoice\.invoice_number\}/);
    expect(sursa).toMatch(/ETICHETA_FARA_NUMAR/);
  });

  it('exportul CSV nu mai promite lei în antet', () => {
    // Antetele erau „Total cu TVA (RON)" peste sume în moneda rândului; 4 din 20
    // de facturi sunt în euro şi ieşeau de ~5,2 ori sub valoare.
    const sursa = fara_comentarii('src/lib/exportInvoicesCsv.ts');
    expect(sursa).not.toMatch(/Total cu TVA \(RON\)/);
    expect(sursa).not.toMatch(/TVA \(RON\)/);
    expect(sursa).toMatch(/header: 'Monedă'/);
    expect(sursa).toMatch(/Curs la emitere/);
  });
});
