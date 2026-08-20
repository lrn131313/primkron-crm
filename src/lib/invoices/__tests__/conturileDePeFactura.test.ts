import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { conturileDePeFactura } from '../conturiDePeFactura';

/**
 * Pe factură apar TOATE conturile bancare.
 *
 * # Ce se vedea
 *
 * PRIMKRON are două conturi — BCR şi Banca Transilvania. Cerând previzualizarea
 * facturii de abonament a HardTech, măsurat pe bază pe 20 aug 2026:
 *
 *     îngheţat pe factură : RO36RNCB… (BCR)
 *     în fişa firmei      : RO36RNCB… (BCR) ŞI RO71BTRL… (Banca Transilvania)
 *
 * Al doilea cont nu ajungea niciodată pe hârtie.
 *
 * # De ce proba citeşte şi celălalt fişier
 *
 * Regula trăieşte în două copii — ecranul (`src/`) şi hârtia (`api/`) — fiindcă
 * `api/` nu importă din `src/`. Două copii se despart în tăcere: ecranul ar
 * scrie „IBAN (RON):" iar hârtia „IBAN:", şi nimeni n-ar observa până când un
 * client ar întreba de ce factura lui arată altfel decât previzualizarea.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const HARTIA = readFileSync(path.join(RADACINA, 'api/_pdf/data/fetchInvoiceData.ts'), 'utf8');

const CONT = (iban: string, banca: string, moneda?: string) => ({
  iban,
  bank_name: banca,
  ...(moneda ? { currency: moneda } : {}),
});

describe('conturile de pe factură', () => {
  it('🟥 le dă pe TOATE, în ordinea din fişă', () => {
    const conturi = conturileDePeFactura(
      [
        CONT('RO36RNCB0581183195520001', 'BCR'),
        CONT('RO71BTRLRONCRT0CZ6318301', 'Banca Transilvania'),
      ],
      null
    );
    expect(conturi.map((c) => c.iban)).toEqual([
      'RO36RNCB0581183195520001',
      'RO71BTRLRONCRT0CZ6318301',
    ]);
  });

  it('moneda apare în etichetă doar dacă contul o spune', () => {
    // Un IBAN nu-şi poartă moneda în cifre. Ghicită, ar trimite banii pe drumul
    // scump — deci lipsa ei se vede ca lipsă.
    expect(
      conturileDePeFactura([CONT('RO49AAAA1B31007593840000', 'BT', 'RON')], null)[0].eticheta
    ).toBe('IBAN (RON):');
    expect(conturileDePeFactura([CONT('RO49AAAA1B31007593840000', 'BT')], null)[0].eticheta).toBe(
      'IBAN:'
    );
  });

  it('🟥 facturile vechi îşi păstrează rubrica veche — actul emis nu se rescrie', () => {
    const conturi = conturileDePeFactura(null, 'RO49AAAA1B31007593840000', 'Banca Transilvania');
    expect(conturi).toEqual([
      { eticheta: 'IBAN:', iban: 'RO49AAAA1B31007593840000', banca: 'Banca Transilvania' },
    ]);
  });

  it('o factură fără niciun cont nu inventează unul', () => {
    expect(conturileDePeFactura([], null)).toEqual([]);
    expect(conturileDePeFactura([{ iban: '   ' }], null)).toEqual([]);
  });

  it('🟥 hârtia citeşte aceeaşi coloană şi scrie aceeaşi etichetă ca ecranul', () => {
    expect(HARTIA).toContain('supplier_bank_accounts');
    // Bucata se lipeşte din două, ca linterul să nu vadă un şablon adevărat:
    // aici e TEXTUL celuilalt fişier, nu cod care se execută.
    expect(HARTIA).toContain(`IBAN (${'$'}{c.currency}):`);
    expect(HARTIA).toContain(`'IBAN:'`);
    // Şi nu mai citeşte lista VIE a firmei — o factură din august se
    // retipăreşte în decembrie cu conturile din august.
    expect(HARTIA).not.toMatch(/dealerships[\s\S]{0,200}bank_accounts/);
  });
});
