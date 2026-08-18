import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Ciorna făcută de bază îngheaţă TOT antetul furnizorului.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat pe 18 aug 2026: `auto_generate_deal_drafts` scria pe factură DOAR
 * numele şi CUI-ul furnizorului. Rezultatul, pe facturile reale din bază:
 *
 *     19 din 23 fără adresă
 *     19 din 23 fără IBAN
 *     19 din 23 fără reg. com., telefon, e-mail
 *
 * Blocul „Furnizor" de pe hârtie ieşea aproape gol. Iar ANAF respinge o factură
 * fără adresa vânzătorului (`BR-RO-080/090`) — deci ciornele făcute automat nu
 * puteau fi transmise, oricât de complete ar fi fost în rest.
 *
 * Comparaţie: completezi un formular şi laşi jumătate din rubricile de sus
 * goale. Îl predai; ţi-l dau înapoi.
 *
 * Sigla şi capitalul social au intrat în aceeaşi poză, dintr-un motiv diferit:
 * se citeau din firma VIE la fiecare deschidere, deci o factură din iunie se
 * retipărea în decembrie cu cifra şi sigla de ACUM.
 *
 * ## Ce păzeşte proba
 *
 * Că migrarea VIE a declanşatorului scrie toate rubricile. Purtarea a fost
 * măsurată direct pe bază: cu 200 pe ciornă şi 999.999 în firmă, ciorna a rămas
 * pe 200.
 */

const RADACINA = path.resolve(__dirname, '../../../..');

/**
 * 🟥 Căutarea e FĂRĂ literă mare/mică. Prima formă folosea `includes('function
 * public.X')`, iar o migrare scrisă cu `CREATE OR REPLACE FUNCTION` (majuscule)
 * nu se potrivea — proba se uita atunci la migrarea VECHE şi cădea arătând un
 * fişier care nu mai avea ultimul cuvânt. Prins pe 18 aug 2026.
 */
/** Migrarea VIE pentru un simbol — ultima pe număr care îl (re)scrie. */
function migrareaVie(simbol: string): { fisier: string; text: string } {
  const dir = path.join(RADACINA, 'supabase/migrations');
  const potrivite = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) =>
      readFileSync(path.join(dir, f), 'utf8').match(
        new RegExp(`function\\s+public\\.${simbol}\\b`, 'i')
      )
    );
  if (!potrivite.length) throw new Error(`nicio migrare nu scrie \`${simbol}\``);
  const fisier = potrivite[potrivite.length - 1];
  return { fisier, text: readFileSync(path.join(dir, fisier), 'utf8') };
}

/** Rubricile care TREBUIE să ajungă în poza de pe factură. */
const RUBRICI = [
  'supplier_reg_com',
  'supplier_address',
  'supplier_city',
  'supplier_county',
  'supplier_iban',
  'supplier_bank',
  'supplier_phone',
  'supplier_email',
  'supplier_capital_social',
  'supplier_logo_url',
];

describe('poza furnizorului, pusă de bază', () => {
  it('🟥 declanşatorul scrie TOATE rubricile furnizorului', () => {
    const { fisier, text } = migrareaVie('auto_generate_deal_drafts');
    for (const rubrica of RUBRICI) {
      expect(text, `${fisier}: lipseşte ${rubrica} din poză`).toContain(rubrica);
    }
  });

  it('🟥 le scrie în AMBELE ciorne — proforma şi factura finală', () => {
    // Declanşatorul face două facturi, pe stări diferite ale vânzării. O poză
    // pusă doar pe una ar lăsa cealaltă la fel de goală ca înainte.
    const { fisier, text } = migrareaVie('auto_generate_deal_drafts');
    const aparitii = text.split('supplier_capital_social').length - 1;
    expect(
      aparitii,
      `${fisier}: apare de ${aparitii} ori, aşteptam cel puţin 2`
    ).toBeGreaterThanOrEqual(2);
  });

  it('🟥 citeşte sigla din `dealership_settings`, nu de pe firmă', () => {
    // Sigla nu stă pe `dealerships`. O citire de pe masa greşită ar întoarce
    // tăcut `null`, iar hârtia ar ieşi fără antet.
    const { text } = migrareaVie('auto_generate_deal_drafts');
    expect(text).toMatch(/FROM public\.dealership_settings\s+s/);
    expect(text).toContain('s.logo_url');
  });

  it('ia contul PRINCIPAL, primul din listă', () => {
    // Owner a cerut „doar un IBAN" pe factură (9 aug 2026).
    const { text } = migrareaVie('auto_generate_deal_drafts');
    expect(text).toContain("bank_accounts -> 0 ->> 'iban'");
    expect(text).toContain("bank_accounts -> 0 ->> 'bank_name'");
  });

  it('coloanele există în bază', () => {
    const dir = path.join(RADACINA, 'supabase/migrations');
    const adaugarea = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .find((f) =>
        readFileSync(path.join(dir, f), 'utf8').includes(
          'add column if not exists supplier_logo_url'
        )
      );
    expect(adaugarea, 'nicio migrare nu adaugă `supplier_logo_url`').toBeTruthy();
  });
});
