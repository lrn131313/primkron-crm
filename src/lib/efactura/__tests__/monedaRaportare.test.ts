import { describe, expect, it } from 'vitest';
import { generateInvoiceXml } from '@/lib/efactura/generateInvoiceXml';
import {
  type InvoiceForXml,
  mapInvoiceToXmlData,
  tvaInLei,
} from '@/lib/efactura/mapInvoiceToXmlData';

/**
 * ANAF cere ca orice factură într-altă monedă decât leul să declare și moneda
 * de contabilizare a TVA (BT-6 = RON) plus suma TVA în lei (BT-111). Fără ele,
 * Schematron-ul respinge factura cu `BR-RO-030` oricât de complete ar fi restul
 * datelor — deci facturile în euro erau, până acum, imposibil de transmis.
 *
 * Rețeta e măsurată contra validatorului public ANAF, prin mutații succesive:
 *
 *   EUR fără BT-6                                → nok  BR-RO-030
 *   EUR + BT-6=RON, fără suma în lei             → nok  BR-53
 *   EUR + BT-6=RON + al 2-lea TaxTotal în lei    → ok ✅
 *
 * Confirmat apoi capăt-la-capăt pe o factură reală din bază: `BR-RO-030` a
 * dispărut din raportul ANAF, restul erorilor rămase fiind de date.
 */

const FACTURA_EUR: InvoiceForXml = {
  invoice_number: 'PKR-2026-0009',
  issue_date: '2026-07-28',
  due_date: '2026-08-04',
  currency: 'EUR',
  exchange_rate_used: 5.2327,
  invoice_type: 'standard',
  supplier_name: 'Test Dealership SRL',
  supplier_cui: 'RO12345674',
  customer_name: 'Ion Popescu',
  total_without_vat: 33884.3,
  vat_total: 7115.7,
  total_with_vat: 41000,
  invoice_lines: [
    {
      line_no: 1,
      description: 'Autoturism',
      quantity: 1,
      unit_code: 'H87',
      unit_price: 33884.3,
      vat_rate: 21,
      line_total: 33884.3,
      vat_amount: 7115.7,
    },
  ],
};

const xmlPentru = (f: InvoiceForXml) => generateInvoiceXml(mapInvoiceToXmlData(f));

describe('TVA raportat în lei pe facturile în altă monedă', () => {
  it('factura în euro declară moneda de contabilizare și suma în lei', () => {
    const xml = xmlPentru(FACTURA_EUR);

    expect(xml).toContain('<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>');
    expect(xml).toContain('<cbc:TaxCurrencyCode>RON</cbc:TaxCurrencyCode>');
    // 7115.70 × 5.2327 = 37234.32
    expect(xml).toContain('<cbc:TaxAmount currencyID="RON">37234.32</cbc:TaxAmount>');
  });

  it('al doilea TaxTotal poartă doar suma, fără să repete defalcarea pe cote', () => {
    // BT-111 e o singură valoare; o a doua defalcare ar fi o taxă în plus.
    const xml = xmlPentru(FACTURA_EUR);
    const bucati = xml.split('<cac:TaxTotal>');
    expect(bucati).toHaveLength(3);
    expect(bucati[2]).not.toContain('TaxSubtotal');
  });

  it('factura în lei nu capătă niciun câmp în plus', () => {
    // Regresia inversă: BT-6 pe o factură RON e la fel de greșit ca lipsa lui
    // pe una în euro — validatorul cere absența lui.
    const xml = xmlPentru({ ...FACTURA_EUR, currency: 'RON', exchange_rate_used: null });

    expect(xml).not.toContain('TaxCurrencyCode');
    expect(xml.split('<cac:TaxTotal>')).toHaveLength(2);
  });
});

describe('tvaInLei', () => {
  it('convertește cu cursul înghețat, rotunjit la bani', () => {
    expect(tvaInLei(FACTURA_EUR)).toBe(37234.32);
  });

  it('factura în lei nu are ce converti', () => {
    expect(tvaInLei({ ...FACTURA_EUR, currency: 'RON' })).toBeUndefined();
  });

  it('fără curs nu inventează unul', () => {
    // A înmulți cu un curs presupus ar tipări o sumă de taxă falsă pe un
    // document fiscal. Mai bine lipsește câmpul, iar validarea spune de ce.
    for (const curs of [null, undefined, 0, -1]) {
      expect(tvaInLei({ ...FACTURA_EUR, exchange_rate_used: curs })).toBeUndefined();
    }
  });
});
