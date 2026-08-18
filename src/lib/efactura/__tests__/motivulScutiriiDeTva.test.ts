import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateInvoiceXml } from '@/lib/efactura/generateInvoiceXml';
import { type InvoiceForXml, mapInvoiceToXmlData } from '@/lib/efactura/mapInvoiceToXmlData';
import { MENTIUNE_MARJA, MENTIUNE_NEPLATITOR, MENTIUNE_SCUTIT } from '@/lib/fiscal/regimMarja';

/**
 * O factură fără TVA trebuie să spună DE CE nu are TVA.
 *
 * # Ce se vedea
 *
 * 🟥 Orice factură cu cotă zero care nu era la marjă primea „Operațiune scutită
 * de TVA" — un text care trece validarea, dar nu spune nimic despre motiv.
 * Măsurat pe 18 aug 2026: Test Dealership SRL e neplătitor de TVA
 * (`dealerships.vat_payer = false`) și toate facturile lui fără TVA ar fi ieșit
 * cu textul general, fără să pomenească art. 310 — articolul care le explică.
 *
 * Comparație: pe bilet scrie „intrare gratuită" în loc de „intrare gratuită pentru
 * copii sub 7 ani". Amândouă sunt adevărate; doar una poate fi verificată.
 *
 * # Ce cere ANAF (probat, nu presupus)
 *
 * Întrebat direct validatorul PUBLIC pe 18 aug 2026, cu o factură de la o firmă
 * neplătitoare:
 *
 *   | Variantă | Răspuns |
 *   |---|---|
 *   | categoria `E` + „Operațiune scutită de TVA" | `ok` |
 *   | categoria `E` + textul care citează art. 310 | `ok` |
 *   | categoria `E` FĂRĂ niciun motiv | `nok` — `BR-E-10` |
 *   | categoria `O` + `VATEX-EU-O` | `nok` — `BR-O-02`, `BR-O-05` |
 *   | `O` + `VATEX-EU-O`, fără `PartyTaxScheme` și fără `Percent` | `nok` — `ERRIdentif` |
 *
 * Deci: textul care citează articolul e acceptat, iar recomandarea care circulă
 * (categoria `O`) NU e aplicabilă în structura noastră. `O` interzice
 * identificatorul de TVA al vânzătorului (`BR-O-02`), iar scoțând
 * `PartyTaxScheme` dispare CUI-ul vânzătorului cu totul și ANAF răspunde „Nu a
 * fost identificat cui vanzator". Categoria nu se schimbă fără să se mute întâi
 * CUI-ul în `PartyLegalEntity` — și n-ar aduce nimic: `E` e deja acceptat.
 *
 * Rândul cu `nok` contează cel mai mult: dovedește că întrebarea către ANAF chiar
 * poate primi „nu".
 */

const RADACINA = path.resolve(__dirname, '../../../..');

const FACTURA_FARA_TVA: InvoiceForXml = {
  invoice_number: 'PKR-2026-000099',
  issue_date: '2026-08-18',
  currency: 'RON',
  invoice_type: 'standard',
  supplier_name: 'Test Dealership SRL',
  supplier_cui: 'RO12345674',
  customer_name: 'Client Exemplu SRL',
  total_without_vat: 100000,
  vat_total: 0,
  total_with_vat: 100000,
  invoice_lines: [
    {
      line_no: 1,
      description: 'Autoturism Dacia Duster, an 2024',
      quantity: 1,
      unit_code: 'BUC',
      unit_price: 100000,
      vat_rate: 0,
      line_total: 100000,
      vat_amount: 0,
    },
  ],
} as InvoiceForXml;

/** Motivul scutirii, citit din XML-ul generat — nu din codul care l-a scris. */
function motivulDinXml(factura: InvoiceForXml): string | null {
  const xml = generateInvoiceXml(mapInvoiceToXmlData(factura));
  const m = xml.match(/<cbc:TaxExemptionReason>([^<]*)<\/cbc:TaxExemptionReason>/);
  return m ? m[1] : null;
}

describe('motivul scutirii de TVA din XML-ul e-Factura', () => {
  it('firma neplătitoare de TVA: motivul citează art. 310', () => {
    expect(motivulDinXml({ ...FACTURA_FARA_TVA, notes: MENTIUNE_NEPLATITOR })).toBe(
      MENTIUNE_NEPLATITOR
    );
  });

  it('regimul marjei: motivul citează art. 312', () => {
    expect(motivulDinXml({ ...FACTURA_FARA_TVA, regim_marja: true, notes: MENTIUNE_MARJA })).toBe(
      MENTIUNE_MARJA
    );
  });

  it('marja BATE menţiunea de neplătitor, dacă apar amândouă', () => {
    // Un dealer plătitor de TVA nu poate fi şi neplătitor; dacă totuşi ajung
    // amândouă pe acelaşi rând, regimul special de la art. 312 e cel care
    // descrie operaţiunea.
    expect(
      motivulDinXml({ ...FACTURA_FARA_TVA, regim_marja: true, notes: MENTIUNE_NEPLATITOR })
    ).toBe(MENTIUNE_MARJA);
  });

  it('altă scutire, fără menţiune cunoscută: textul general', () => {
    expect(motivulDinXml({ ...FACTURA_FARA_TVA, notes: null })).toBe(MENTIUNE_SCUTIT);
  });

  it('🟥 nu ia ORICE text din „Observaţii" şi-l pune în actul fiscal', () => {
    // `notes` e editabil de dealer. Se compară cu constanta scrisă de bază, nu
    // se copiază orb: altfel orice notiţă internă ajungea în XML-ul de la ANAF.
    expect(motivulDinXml({ ...FACTURA_FARA_TVA, notes: 'de discutat cu clientul' })).toBe(
      MENTIUNE_SCUTIT
    );
  });

  it('factura CU TVA n-are motiv de scutire deloc', () => {
    const cuTva: InvoiceForXml = {
      ...FACTURA_FARA_TVA,
      total_without_vat: 82644.63,
      vat_total: 17355.37,
      invoice_lines: [{ ...FACTURA_FARA_TVA.invoice_lines[0], vat_rate: 21, vat_amount: 17355.37 }],
    };
    expect(motivulDinXml(cuTva)).toBeNull();
  });

  it('🟥 acelaşi text în bază şi în cod', () => {
    // Postgres nu poate importa din TypeScript, deci menţiunea trăieşte o dată
    // în migrare şi o dată aici. Se caută migrarea VIE — ultima pe număr care
    // rescrie funcţia de regim.
    const dir = path.join(RADACINA, 'supabase/migrations');
    const vie = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .filter((f) =>
        readFileSync(path.join(dir, f), 'utf-8').includes(
          'function public.regimul_de_tva_al_facturii'
        )
      )
      .pop();
    if (!vie) throw new Error('nicio migrare nu scrie `regimul_de_tva_al_facturii`');
    expect(readFileSync(path.join(dir, vie), 'utf-8'), `migrarea vie: ${vie}`).toContain(
      MENTIUNE_NEPLATITOR
    );
  });
});
