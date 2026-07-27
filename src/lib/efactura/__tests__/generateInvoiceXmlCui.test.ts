import { describe, expect, it } from 'vitest';
import { generateInvoiceXml, type InvoiceXmlData } from '../generateInvoiceXml';

/**
 * CUI-ul în XML: exact un prefix `RO`, oricum ar arăta valoarea din bază.
 *
 * Generatorul făcea necondiţionat `` `RO${cui}` ``, iar în bază CUI-urile au
 * DEJA prefixul — rezulta `RORO12345678`, pe care ANAF îl respinge cu BR-CO-09.
 * Niciuna dintre facturile reale n-ar fi trecut.
 *
 * Formele de mai jos sunt cele MĂSURATE în `dealerships.cui` şi
 * `invoices.supplier_cui`, nu inventate: cu prefix, fără prefix, cu tab în faţă,
 * cu minuscule. Inconsistenţa în ambele sensuri e motivul pentru care „şterge
 * RO" ar fi fost la fel de greşit ca „adaugă RO".
 */

function factura(peste: Partial<InvoiceXmlData> = {}): InvoiceXmlData {
  return {
    invoiceNumber: 'PKR-2026-0001',
    issueDate: '2026-07-27',
    currencyCode: 'RON',
    invoiceTypeCode: '380',
    supplier: {
      name: 'Test Dealership SRL',
      cui: 'RO12345674',
      regCom: 'J40/1234/2020',
      address: 'Strada Exemplu 10',
      city: 'Sector 1',
      county: 'RO-B',
      countryCode: 'RO',
      postalCode: '010101',
    },
    customer: {
      name: 'QA Complet Auto SRL',
      cui: 'RO45123208',
      address: 'Lalelelor 12',
      city: 'Cluj-Napoca',
      county: 'RO-CJ',
      countryCode: 'RO',
    },
    lines: [
      {
        id: 1,
        description: 'Autoturism Dacia Duster',
        quantity: 1,
        unitCode: 'H87',
        unitPrice: 100,
        vatRate: 21,
        vatCategoryCode: 'S',
        lineTotal: 100,
        vatAmount: 21,
      },
    ],
    totals: {
      lineExtensionAmount: 100,
      taxExclusiveAmount: 100,
      taxInclusiveAmount: 121,
      payableAmount: 121,
    },
    vatBreakdown: [{ taxableAmount: 100, taxAmount: 21, vatRate: 21, vatCategoryCode: 'S' }],
    ...peste,
  };
}

/** Toate valorile din `cbc:CompanyID` de sub un `cac:PartyTaxScheme`. */
function codurileDeTva(xml: string): string[] {
  return [...xml.matchAll(/<cac:PartyTaxScheme>\s*<cbc:CompanyID>([^<]*)<\/cbc:CompanyID>/g)].map(
    (m) => m[1]
  );
}

describe('prefixul de ţară apare exact o dată', () => {
  it.each([
    ['cu prefix — cazul care rupea totul', 'RO12345674'],
    ['fără prefix', '12345674'],
    ['cu minuscule', 'ro12345674'],
    ['cu tab în faţă', '\tRO12345674'],
    ['cu spaţiu neîntrerupt', ' RO12345674'],
    ['cu prefix deja dublat', 'RORO12345674'],
  ])('%s', (_eticheta, cui) => {
    const xml = generateInvoiceXml(factura({ supplier: { ...factura().supplier, cui } }));
    expect(codurileDeTva(xml)).toContain('RO12345674');
    expect(xml).not.toMatch(/RORO/);
  });

  it('şi pentru client, nu doar pentru furnizor', () => {
    const xml = generateInvoiceXml(
      factura({ customer: { ...factura().customer, cui: 'RO45123208' } })
    );
    expect(codurileDeTva(xml)).toContain('RO45123208');
    expect(xml).not.toMatch(/RORO/);
  });
});

describe('ce NU e CUI nu primeşte cod de TVA', () => {
  it('un client persoană fizică nu capătă `PartyTaxScheme`', () => {
    const xml = generateInvoiceXml(
      factura({
        customer: {
          ...factura().customer,
          cui: undefined,
          cnp: '1900101410011',
        } as InvoiceXmlData['customer'],
      })
    );
    expect(codurileDeTva(xml)).toEqual(['RO12345674']); // doar furnizorul
    expect(xml).toContain('1900101410011');
  });

  it('text care nu e CUI nu devine `ROtext`', () => {
    // Garda veche era `c.cui ?` — truthy, deci orice şir trecea.
    const xml = generateInvoiceXml(
      factura({ customer: { ...factura().customer, cui: 'nu stiu' } })
    );
    expect(xml).not.toMatch(/ROnu stiu/);
    expect(codurileDeTva(xml)).toEqual(['RO12345674']);
  });

  it('un CNP de 13 cifre NU e tratat drept cod de TVA', () => {
    // Limita de 2-10 cifre din `parseCui` e ceea ce împiedică asta.
    const xml = generateInvoiceXml(
      factura({ customer: { ...factura().customer, cui: '1900101410011' } })
    );
    expect(codurileDeTva(xml)).toEqual(['RO12345674']);
  });
});
