import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  ceFisierEsteSigla,
  conturileFacturii,
  ETICHETA_FARA_NUMAR_IN_ARHIVA,
  type FacturaDeTiparit,
  facturaPrintabila,
  felulImaginii,
  MENTIUNE_MARJA_IN_ARHIVA,
  numarulFacturii,
  numeleFacturii,
  SUBSOL_LEGAL_IN_ARHIVA,
} from '../arhiva';

/**
 * Factura din arhivă spune acelaşi lucru ca hârtia.
 *
 * # Ce se vedea
 *
 * Dealerul care pleacă primeşte o arhivă, iar „CITESTE-MA.txt" îi spune de ce:
 * Legea 82/1991 art. 25 îl obligă să ţină documentele financiar-contabile cinci
 * ani. Numai că facturile — exact documentele alea — plecau doar ca rânduri de
 * CSV. Măsurat 21 aug 2026: în tot depozitul erau 19 PDF-uri, TOATE contracte
 * semnate, şi niciun PDF de factură. PDF-ul facturii se face la cerere, pe alt
 * server, cu sesiune de om, şi nu se păstrează nicăieri.
 *
 * # De ce desenul stă a treia oară
 *
 * Arhiva e o funcţie Deno; nu poate importa nici din `api/`, nici din `src/`.
 * Aşa că regulile mici (menţiunea marjei, „Fără număr", subsolul legal) sunt
 * scrise încă o dată — la fel ca în `api/`, din acelaşi motiv.
 *
 * Proba de mai jos citeşte CELELALTE fişiere, nu o copie a lor. Dacă textul se
 * schimbă într-un loc şi nu în celălalt, cade aici.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (p: string) => readFileSync(path.join(RADACINA, p), 'utf8');

const SABLONUL_DE_HARTIE = 'api/_pdf/templates/invoice/factura.html';

const FACTURA: FacturaDeTiparit = {
  id: '11111111-2222-3333-4444-555555555555',
  invoice_number: 'HTM 0242',
  invoice_type: 'standard',
  issue_date: '2026-06-09',
  due_date: '2026-06-19',
  currency: 'RON',
  regim_marja: false,
  notes: null,
  total_without_vat: 10000,
  vat_total: 2100,
  total_with_vat: 12100,
  anaf_index_incarcare: '4837291',
  supplier_name: 'HardTech Motors SRL',
  supplier_reg_com: 'J2024000398080',
  supplier_cui: 'RO49548767',
  supplier_address: 'Str. Buzeşti 11',
  supplier_city: 'Mun. Braşov',
  supplier_county: 'jud. Braşov',
  supplier_iban: 'RO49AAAA1B31007593840000',
  supplier_bank_accounts: [
    { iban: 'RO49AAAA1B31007593840000', currency: 'RON' },
    { iban: 'RO12BBBB1B31007593840001', currency: 'EUR' },
  ],
  supplier_phone: '0721000111',
  supplier_email: 'office@hardtech.ro',
  supplier_capital_social: 200,
  supplier_logo_url:
    'https://rlimecnytanppzmgbtlp.supabase.co/storage/v1/object/public/dealership_assets/abc/logo.png',
  customer_name: 'Popescu Ion',
  customer_cui: null,
  customer_cnp: '1900101080011',
  customer_address: 'Str. Lungă 4',
  customer_county: 'Braşov',
  customer_email: 'ion@exemplu.ro',
  customer_phone: '0722333444',
  linii: [
    {
      line_no: 1,
      description: 'Dacia Duster 2021\nMotorizare 1.5 dCi\nKm 84.000',
      unit_code: 'buc',
      quantity: 1,
      unit_price: 10000,
      vat_rate: 21,
      line_total: 10000,
      vat_amount: 2100,
      vin: 'UU1HSDCEN12345678',
    },
  ],
};

const CU_MARJA: FacturaDeTiparit = {
  ...FACTURA,
  invoice_number: 'HTM 0230',
  regim_marja: true,
  vat_total: 0,
  total_with_vat: 10000,
  notes: MENTIUNE_MARJA_IN_ARHIVA,
  linii: [{ ...FACTURA.linii[0], vat_rate: 0, vat_amount: 0 }],
};

describe('factura din arhivă nu se desparte de hârtie', () => {
  it('🟥 poartă fiecare cuvânt tipărit de şablonul validat', () => {
    /* Lista NU se scrie de mână — listele scrise de mână rămân în urmă de
       fiecare dată. Se scoate din şablonul de hârtie: se taie comentariile,
       stilul, expresiile Handlebars şi etichetele, şi rămân cuvintele pe care
       le CITEŞTE clientul. Fiecare trebuie să fie şi pe pagina din arhivă. */
    const cuvinteleHartiei = new Set(
      citeste(SABLONUL_DE_HARTIE)
        .replace(/\{\{!--[\s\S]*?--\}\}/g, '')
        .replace(/<style>[\s\S]*?<\/style>/g, '')
        .replace(/\{\{[^}]*\}\}/g, ' ')
        .replace(/<[^>]*>/g, ' ')
        .split(/[^A-Za-zĂÂÎȘȚăâîșțşţ]+/)
        .filter((c) => c.length >= 3)
    );
    expect(cuvinteleHartiei.size).toBeGreaterThan(25);

    const pagina = facturaPrintabila(FACTURA);
    const lipsa = [...cuvinteleHartiei].filter((c) => !pagina.includes(c));
    expect(lipsa).toEqual([]);
  });

  it('🟥 menţiunea marjei e scrisă la fel ca pe hârtie', () => {
    const dinApi = citeste('api/_pdf/data/fetchInvoiceData.ts');
    expect(dinApi).toContain(MENTIUNE_MARJA_IN_ARHIVA);
  });

  it('🟥 ciorna scrie ce scrie şi pe ecran', () => {
    const dinEcran = citeste('src/lib/invoices/numarFactura.ts');
    expect(dinEcran).toContain(`'${ETICHETA_FARA_NUMAR_IN_ARHIVA}'`);
    expect(numarulFacturii('')).toBe(ETICHETA_FARA_NUMAR_IN_ARHIVA);
    expect(numarulFacturii('DRAFT-8f2c')).toBe(ETICHETA_FARA_NUMAR_IN_ARHIVA);
    expect(numarulFacturii('TEST-LIVE-1')).toBe(ETICHETA_FARA_NUMAR_IN_ARHIVA);
    expect(numarulFacturii(' HTM 0242 ')).toBe('HTM 0242');
  });

  it('🟥 subsolul legal e cuvânt cu cuvânt cel de pe hârtie', () => {
    expect(citeste(SABLONUL_DE_HARTIE)).toContain(SUBSOL_LEGAL_IN_ARHIVA);
  });
});

describe('ce scrie în coloana de TVA', () => {
  it('🟥 la marjă stă MENŢIUNEA, nu un „0.00"', () => {
    /* Un „0.00" ar spune „taxă zero" — fals: la marjă taxa există, e în preţ. */
    const pagina = facturaPrintabila(CU_MARJA);
    expect(pagina).toContain(MENTIUNE_MARJA_IN_ARHIVA);
    expect(pagina).toContain('Cota TVA (TVA Inclus)');
    expect(pagina).not.toMatch(/class="la-dreapta">0\.00</);
  });

  it('la regim normal stă cifra şi cota', () => {
    const pagina = facturaPrintabila(FACTURA);
    expect(pagina).toContain('Cota TVA (21% - Normala)');
    expect(pagina).toContain('>2100.00<');
    expect(pagina).not.toContain(MENTIUNE_MARJA_IN_ARHIVA);
  });

  it('o firmă neplătitoare îşi spune motivul, nu tace', () => {
    const pagina = facturaPrintabila({
      ...FACTURA,
      vat_total: 0,
      total_with_vat: 10000,
      notes: 'Scutit de TVA conform art. 310 din Codul fiscal',
      linii: [{ ...FACTURA.linii[0], vat_rate: 0, vat_amount: 0 }],
    });
    expect(pagina).toContain('Cota TVA (Neplatitor)');
    expect(pagina).toContain('Scutit de TVA conform art. 310 din Codul fiscal');
  });
});

describe('poza îngheţată se tipăreşte întreagă', () => {
  it('🟥 apar AMÂNDOUĂ conturile bancare, cu moneda lor', () => {
    const pagina = facturaPrintabila(FACTURA);
    expect(pagina).toContain('IBAN (RON):');
    expect(pagina).toContain('RO49AAAA1B31007593840000');
    expect(pagina).toContain('IBAN (EUR):');
    expect(pagina).toContain('RO12BBBB1B31007593840001');
  });

  it('o factură veche, fără listă de conturi, îl scrie pe cel îngheţat', () => {
    expect(conturileFacturii(null, 'RO88CCCC1B31007593840002')).toEqual([
      { eticheta: 'IBAN:', iban: 'RO88CCCC1B31007593840002' },
    ]);
    expect(conturileFacturii([], null)).toEqual([]);
  });

  it('capitalul social şi datele firmei sunt cele de pe factură', () => {
    const pagina = facturaPrintabila(FACTURA);
    expect(pagina).toContain('J2024000398080');
    expect(pagina).toContain('RO49548767');
    expect(pagina).toContain('Str. Buzeşti 11, Mun. Braşov, jud. Braşov');
    expect(pagina).toContain('Capital social:');
    expect(pagina).toContain('>200<');
  });

  it('data se scrie româneşte, fără să treacă prin fusul orar', () => {
    const pagina = facturaPrintabila(FACTURA);
    expect(pagina).toContain('09.06.2026');
    expect(pagina).toContain('19.06.2026');
  });

  it('seria de şasiu nu se scrie de două ori', () => {
    const cuVinInDescriere = facturaPrintabila({
      ...FACTURA,
      linii: [{ ...FACTURA.linii[0], description: 'Dacia Duster\nVIN UU1HSDCEN12345678' }],
    });
    expect(cuVinInDescriere).not.toContain('Serie Sasiu:');
    expect(facturaPrintabila(FACTURA)).toContain('Serie Sasiu: UU1HSDCEN12345678');
  });
});

describe('pagina nu se lasă stricată de ce a scris clientul', () => {
  it('🟥 un nume cu semne de HTML rămâne text', () => {
    const pagina = facturaPrintabila({
      ...FACTURA,
      customer_name: '<script>alert("hopa")</script>',
    });
    expect(pagina).not.toContain('<script>alert');
    expect(pagina).toContain('&lt;script&gt;');
  });
});

describe('sigla se ia din fişierele deja descărcate', () => {
  it('🟥 se potriveşte pe coadă, nu pe adresa întreagă', () => {
    expect(
      ceFisierEsteSigla(FACTURA.supplier_logo_url, [
        'car_images/abc/masina.jpg',
        'dealership_assets/abc/logo.png',
      ])
    ).toBe('dealership_assets/abc/logo.png');
  });

  it('adresa semnată, cu parametri, duce la acelaşi obiect', () => {
    expect(
      ceFisierEsteSigla(
        'https://x.supabase.co/storage/v1/object/sign/dealership_assets/abc/logo.png?token=eyJ',
        ['dealership_assets/abc/logo.png']
      )
    ).toBe('dealership_assets/abc/logo.png');
  });

  it('fără siglă în arhivă, pagina scrie numele furnizorului', () => {
    expect(ceFisierEsteSigla(FACTURA.supplier_logo_url, ['car_images/abc/x.jpg'])).toBeNull();
    expect(ceFisierEsteSigla(null, ['dealership_assets/abc/logo.png'])).toBeNull();
    const pagina = facturaPrintabila(FACTURA, null);
    expect(pagina).toContain('class="fa-nume-furnizor">HardTech Motors SRL');
    expect(pagina).not.toContain('<img');
  });

  it('sigla pusă în pagină e o imagine, nu o legătură către serverele noastre', () => {
    const pagina = facturaPrintabila(FACTURA, 'data:image/png;base64,iVBORw0KGgo=');
    expect(pagina).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(pagina).not.toContain('supabase.co');
  });

  it('felul imaginii se ia din coada numelui', () => {
    expect(felulImaginii('a/logo.PNG')).toBe('image/png');
    expect(felulImaginii('a/logo.jpeg')).toBe('image/jpeg');
    expect(felulImaginii('a/logo.svg')).toBe('image/svg+xml');
    expect(felulImaginii('a/logo')).toBe('application/octet-stream');
  });
});

describe('numele fişierului din arhivă', () => {
  it('poartă numărul întâi, ca dosarul să rămână în ordine', () => {
    expect(numeleFacturii(FACTURA)).toBe('HTM 0242 - Popescu Ion.html');
  });

  it('o ciornă fără număr şi fără client nu rămâne fără nume', () => {
    expect(numeleFacturii({ ...FACTURA, invoice_number: null, customer_name: null })).toBe(
      'Fara numar.html'
    );
  });

  it('diacriticele se scot — numele trece prin orice sistem de fişiere', () => {
    expect(numeleFacturii({ ...FACTURA, customer_name: 'Ţuţea Şerban' })).toBe(
      'HTM 0242 - Tutea Serban.html'
    );
  });
});
