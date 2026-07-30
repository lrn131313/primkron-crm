import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOCUMENT_TYPE_LABELS, SERII_CARE_CHIAR_NUMEROTEAZA } from '@/hooks/useDocumentSeries';

/**
 * Poarta pentru ecranul „Serii" din Setări.
 *
 * # Ce s-a văzut
 *
 * Patronul intra în Setări, punea prefixul „ZZTEST-" cu start 500 pe tipul
 * „Contract Vânzare-Cumpărare", apăsa Salvează, primea „Seriile au fost
 * actualizate" — și pe hârtia clientului ieșea `CC-2026-0001`. Cinci din cele
 * șase rânduri erau căsuțe care se salvau frumos și nu schimbau nimic.
 *
 * # De ce
 *
 * Tabelul `document_series` are șase tipuri, dar o singură funcție din bază îl
 * citește: `next_stock_number`. Numerele documentelor vin din declanșatorul
 * `generate_contract_number`, care are prefixele scrise în el; numerele
 * facturilor vin din `invoice_series`, alt tabel, fiindcă seria de facturi se
 * declară la ANAF.
 *
 * Testul ăsta ține două lucruri: că lista de tipuri arătate rămâne doar cea
 * legată de bază, și că ecranul chiar filtrează după ea (nu doar o importă).
 * Dacă cineva mai leagă un tip, adaugă tipul în listă ȘI verifică aici.
 */
describe('seriile arătate în Setări', () => {
  it('conține doar tipul citit de bază — numărul de stoc', () => {
    expect([...SERII_CARE_CHIAR_NUMEROTEAZA]).toEqual(['stock_number']);
  });

  it('nu arată tipurile pe care nu le citește nimeni', () => {
    // Cele cinci rânduri decorative de dinainte.
    for (const mort of ['antecontract', 'contract', 'factura', 'chitanta', 'proces_verbal']) {
      expect(SERII_CARE_CHIAR_NUMEROTEAZA).not.toContain(mort);
    }
  });

  it('fiecare tip arătat are o etichetă în română', () => {
    for (const tip of SERII_CARE_CHIAR_NUMEROTEAZA) {
      expect(DOCUMENT_TYPE_LABELS[tip]).toBeTruthy();
    }
  });

  it('ecranul filtrează după listă, nu doar o importă', () => {
    const sursa = readFileSync(
      join(process.cwd(), 'src/components/settings/DocumentSeriesTab.tsx'),
      'utf8'
    );
    // Filtrul trebuie să existe și să fie aplicat pe datele venite din hook.
    expect(sursa).toMatch(/SERII_CARE_CHIAR_NUMEROTEAZA\.includes\(\s*s\.document_type\s*\)/);
    expect(sursa).toMatch(/toateSeriile\?\.filter\(/);
    // Randările NU au voie să treacă peste lista neatinsă.
    expect(sursa).not.toMatch(/toateSeriile\.map\(/);
  });

  it('explică pe ecran de unde vin numerele documentelor și ale facturilor', () => {
    const sursa = readFileSync(
      join(process.cwd(), 'src/components/settings/DocumentSeriesTab.tsx'),
      'utf8'
    );
    // Fără explicație, lipsa căsuțelor arată ca o funcție care s-a stricat.
    expect(sursa).toMatch(/nu se pot schimba de aici/);
    expect(sursa).toMatch(/ANAF/);
  });

  it('cardul cu seria facturilor rămâne la vedere chiar dacă nu există serie de stoc', () => {
    const sursa = readFileSync(
      join(process.cwd(), 'src/components/settings/DocumentSeriesTab.tsx'),
      'utf8'
    );
    // Două randări ale cardului: cea normală și cea din starea goală. Dacă
    // rămâne una singură, dealerul fără serie de stoc nu mai poate configura
    // seria de facturi — deci nu mai poate emite facturi fiscale.
    const apariti = sursa.match(/<InvoiceSeriesCard \/>/g) ?? [];
    expect(apariti.length).toBe(2);
  });
});
