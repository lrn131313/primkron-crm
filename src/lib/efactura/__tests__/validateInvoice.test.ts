import { describe, expect, it } from 'vitest';
import type { InvoiceWithLines } from '@/hooks/useInvoices';
import { validateInvoiceForAnaf } from '../validateInvoice';

/**
 * Factura de referință e IDENTICĂ cu fixture-ul din
 * `scripts/validate-efactura-xml.ts`, pe care validatorul PUBLIC al ANAF îl
 * acceptă (`{"stare":"ok"}`).
 *
 * De aici vine valoarea testului: dacă validatorul local ar respinge o factură
 * pe care ANAF o acceptă, ar bloca degeaba un dealer; dacă ar accepta una pe
 * care ANAF o respinge, l-ar trimite la un refuz. Ambele direcții contează.
 */
function facturaAcceptataDeAnaf(peste: Partial<InvoiceWithLines> = {}): InvoiceWithLines {
  return {
    id: 'f-1',
    invoice_number: 'PKR-2026-000001',
    issue_date: '2026-07-27',
    due_date: '2026-08-26',
    currency: 'RON',
    invoice_type: 'standard',
    anaf_status: 'draft',
    payment_method: 'transfer',
    payment_terms: 'Plata în 30 de zile',
    notes: null,

    supplier_name: 'Test Dealership SRL',
    supplier_cui: 'RO12345674',
    supplier_reg_com: 'J40/1234/2020',
    supplier_address: 'Strada Exemplu 10',
    supplier_city: 'Sector 1',
    supplier_county: 'București',

    customer_name: 'Client Exemplu SRL',
    customer_cui: 'RO45123208',
    customer_cnp: null,
    customer_address: 'Bulevardul Clientului 5',
    customer_city: 'Cluj-Napoca',
    customer_county: 'Cluj',

    total_without_vat: 82644.63,
    vat_total: 17355.37,
    total_with_vat: 100000,

    invoice_lines: [
      {
        id: 'l-1',
        line_no: 1,
        description: 'Autoturism Dacia Duster, an 2024',
        quantity: 1,
        unit_code: 'H87',
        unit_price: 82644.63,
        vat_rate: 21,
        line_total: 82644.63,
        vat_amount: 17355.37,
        discount_amount: 0,
        vin: 'UU1HSDCCG12345678',
      },
    ],
    ...peste,
  } as unknown as InvoiceWithLines;
}

const erori = (inv: InvoiceWithLines) =>
  validateInvoiceForAnaf(inv).filter((e) => e.severity === 'error');
const reguli = (inv: InvoiceWithLines) => erori(inv).map((e) => e.regula);

describe('alinierea cu validatorul real ANAF', () => {
  it('factura pe care ANAF o ACCEPTĂ nu produce nicio eroare locală', () => {
    expect(erori(facturaAcceptataDeAnaf())).toEqual([]);
  });
});

describe('regulile raportate efectiv de ANAF pe facturile din bază', () => {
  it('BR-02 — număr gol', () => {
    expect(reguli(facturaAcceptataDeAnaf({ invoice_number: '' }))).toContain('BR-02');
  });

  it('BR-RO-010 — „DRAFT-<uuid>" nu e număr de factură', () => {
    // `!invoice.invoice_number` trecea peste asta: string-ul e truthy.
    expect(reguli(facturaAcceptataDeAnaf({ invoice_number: 'DRAFT-aa2a5d2a-2ba7' }))).toContain(
      'BR-RO-010'
    );
  });

  it('BR-RO-080 — adresa cumpărătorului', () => {
    expect(reguli(facturaAcceptataDeAnaf({ customer_address: null }))).toContain('BR-RO-080');
  });

  it('BR-RO-090 — localitatea cumpărătorului', () => {
    expect(reguli(facturaAcceptataDeAnaf({ customer_city: null }))).toContain('BR-RO-090');
  });

  it('BR-RO-120 — fără CUI ȘI fără CNP', () => {
    expect(reguli(facturaAcceptataDeAnaf({ customer_cui: null, customer_cnp: null }))).toContain(
      'BR-RO-120'
    );
  });

  it('BR-RO-120 nu se declanșează pentru o persoană fizică cu CNP', () => {
    expect(
      reguli(facturaAcceptataDeAnaf({ customer_cui: null, customer_cnp: '1900101410011' }))
    ).not.toContain('BR-RO-120');
  });

  it('BR-CO-25 — nici scadență, nici termen de plată', () => {
    expect(reguli(facturaAcceptataDeAnaf({ due_date: null, payment_terms: null }))).toContain(
      'BR-CO-25'
    );
  });

  it('BR-CO-25 e mulțumit cu oricare dintre ele', () => {
    expect(reguli(facturaAcceptataDeAnaf({ due_date: null }))).not.toContain('BR-CO-25');
    expect(reguli(facturaAcceptataDeAnaf({ payment_terms: null }))).not.toContain('BR-CO-25');
  });

  it('BR-RO-100 — București fără sector nicăieri', () => {
    expect(
      reguli(
        facturaAcceptataDeAnaf({
          supplier_city: 'București',
          supplier_address: 'Bulevardul Unirii 10',
        })
      )
    ).toContain('BR-RO-100');
  });

  it('nu confundă „Strada Sectorului" cu un sector', () => {
    // `sectorului` NU e urmat de cifră imediat, deci nu se potrivește.
    expect(
      reguli(
        facturaAcceptataDeAnaf({
          supplier_city: 'București',
          supplier_address: 'Strada Sectorului 12',
        })
      )
    ).toContain('BR-RO-100');
  });

  it('BR-RO-100 acceptă sectorul scris în adresă, nu doar în oraș', () => {
    expect(
      reguli(
        facturaAcceptataDeAnaf({
          supplier_city: 'București',
          supplier_address: 'Str. Exemplu 10, sector 3',
        })
      )
    ).not.toContain('BR-RO-100');
  });

  it('BR-RO-100 nu se aplică în afara Bucureștiului', () => {
    expect(
      reguli(facturaAcceptataDeAnaf({ supplier_county: 'Cluj', supplier_city: 'Cluj-Napoca' }))
    ).not.toContain('BR-RO-100');
  });

  it('ERRIdentif — cifra de control a CUI-ului cumpărătorului', () => {
    // Exact eroarea primită de la ANAF: „CUI cumparator incorect".
    expect(reguli(facturaAcceptataDeAnaf({ customer_cui: 'RO45123203' }))).toContain('ERRIdentif');
  });

  it('ERRIdentif — și pentru furnizor', () => {
    expect(reguli(facturaAcceptataDeAnaf({ supplier_cui: 'RO12345678' }))).toContain('ERRIdentif');
  });

  it('BR-CO-10 — antetul nu e suma liniilor', () => {
    // Cazul real din bază: antet scris de trigger, linii adăugate separat.
    expect(reguli(facturaAcceptataDeAnaf({ total_without_vat: 32352.94 }))).toContain('BR-CO-10');
  });

  it('BR-CO-15 — total cu TVA ≠ bază + taxă', () => {
    expect(reguli(facturaAcceptataDeAnaf({ total_with_vat: 99999 }))).toContain('BR-CO-15');
  });

  it('BR-16 — factură fără nicio linie (14 din 16 din bază)', () => {
    expect(reguli(facturaAcceptataDeAnaf({ invoice_lines: [] }))).toContain('BR-16');
  });
});

describe('proforma nu e document fiscal', () => {
  it('e refuzată explicit, nu trimisă cu codul 325', () => {
    const e = erori(facturaAcceptataDeAnaf({ invoice_type: 'proforma' }));
    expect(e.some((x) => x.field === 'invoice_type')).toBe(true);
  });

  it('storno rămâne transmisibil', () => {
    expect(
      erori(facturaAcceptataDeAnaf({ invoice_type: 'storno' })).some(
        (x) => x.field === 'invoice_type'
      )
    ).toBe(false);
  });
});

describe('protecții care existau deja', () => {
  it('refuză retrimiterea unei facturi deja trimise', () => {
    expect(
      erori(facturaAcceptataDeAnaf({ anaf_status: 'sent' })).some((x) => x.field === 'anaf_status')
    ).toBe(true);
  });

  it('avertizează la plafonul de numerar, fără să blocheze', () => {
    const r = validateInvoiceForAnaf(facturaAcceptataDeAnaf({ payment_method: 'cash' }));
    const plafon = r.find((x) => x.field === 'payment_method');
    expect(plafon?.severity).toBe('warning');
  });
});
