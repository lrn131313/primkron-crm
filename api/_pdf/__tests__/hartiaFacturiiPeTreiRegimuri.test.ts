import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const RADACINA = path.resolve(__dirname, '../../..');

import { renderTemplate } from '../utils/template-engine.js';

/**
 * Hârtia facturii, pe cele TREI regimuri de TVA.
 *
 * # Ce se vedea
 *
 * 🟥 Butonul „Descarcă PDF" nu făcea nimic: doar o notificare „Generarea PDF nu
 * este încă disponibilă." Erau DOUĂ butoane care arătau la fel şi minţeau
 * amândouă. Dealerul putea emite factura, îi putea da număr fiscal, o putea
 * trimite la ANAF — şi nu i-o putea da clientului.
 *
 * # De ce trei regimuri şi nu două
 *
 * Aşezarea (copiată după facturile reale HTM 0230/0242) ştia de două: normal şi
 * marjă. Al treilea a apărut pe 18 aug 2026, măsurat: o firmă NEPLĂTITOARE de
 * TVA (art. 310) tipărea „Cota TVA (0% - Normala)" şi o coloană de TVA cu
 * `0.00` — fără menţiunea pe care art. 319 alin. (20) lit. l) o cere pe hârtie.
 *
 * | | normal | marjă (art. 312) | neplătitor (art. 310) |
 * |---|---|---|---|
 * | antet | „21% - Normala" | „TVA Inclus" | „Neplatitor" |
 * | coloana TVA | cifra | MENŢIUNEA | MENŢIUNEA |
 * | subtotal TVA | suma | 0.00 | 0.00 |
 *
 * Proba randează ŞABLONUL ADEVĂRAT şi se uită în HTML-ul ieşit — nu în codul
 * care l-a scris.
 */

const LINIE = {
  line_no: 1,
  nume: 'Volkswagen Passat 2021',
  specificatii: ['Serie motor: CZE123456', 'Putere: 150 CP'],
  serie_sasiu: 'WVWZZZ3CZME123456',
  unit_code: 'BUC',
  quantity: 1,
  unit_price: '120000.00',
  line_total: '120000.00',
  vat_amount: '25200.00',
};

const BAZA = {
  supplier: {
    name: 'HardTech Motors SRL',
    reg_com: 'J12/1234/2024',
    cui: 'RO49548767',
    adresa: 'Str. Exemplu 10, Cluj-Napoca, Cluj',
    conturi: [{ eticheta: 'IBAN (RON):', iban: 'RO86RZBR0000060029080609' }],
    phone: '+40721000000',
    email: 'contact@hardtech.ro',
    capital_social: '200',
    logo_base64: null,
  },
  customer: {
    name: 'Ion Popescu',
    cif_cnp: '1900101000000',
    adresa: 'Str. Clientului 5',
    county: 'Cluj',
    email: null,
    phone: null,
  },
  lines: [LINIE],
  car: { make: 'Volkswagen', model: 'Passat' },
};

function randeaza(invoice: Record<string, unknown>): string {
  return renderTemplate('invoice', 'factura', { ...BAZA, invoice } as Record<string, unknown>);
}

const NORMAL = {
  invoice_number: 'HTM-2026-0242',
  tip_eticheta: 'Factura',
  issue_date: '18.08.2026',
  due_date: '17.09.2026',
  moneda: 'RON',
  antet_cota: '21% - Normala',
  mentiune_in_loc_de_cifra: false,
  mentiune: null,
  total_without_vat: '120000.00',
  vat_total: '25200.00',
  total_with_vat: '145200.00',
  anaf_index_incarcare: null,
};

const MENTIUNE_MARJA = 'Regim special conform art. 312 regimul marjei - bunuri second-hand';
const MENTIUNE_NEPLATITOR = 'Neplătitor de TVA conform art. 310 din Codul fiscal';

describe('hârtia facturii', () => {
  it('regim normal: cifra de TVA în coloană, cota în antet', () => {
    const html = randeaza(NORMAL);
    expect(html).toContain('Cota TVA (21% - Normala)');
    expect(html).toContain('25200.00');
    expect(html).not.toContain(MENTIUNE_MARJA);
  });

  it('regimul marjei: MENŢIUNEA în loc de cifră', () => {
    const html = randeaza({
      ...NORMAL,
      antet_cota: 'TVA Inclus',
      mentiune_in_loc_de_cifra: true,
      mentiune: MENTIUNE_MARJA,
      vat_total: '0.00',
    });
    expect(html).toContain('Cota TVA (TVA Inclus)');
    expect(html).toContain(MENTIUNE_MARJA);
    // Cifra de pe linie NU mai apare în coloana de TVA.
    expect(html).not.toMatch(/f-mentiune-celula[^>]*>\s*25200\.00/);
  });

  it('🟥 firmă neplătitoare: menţiunea art. 310, nu un „0.00" mut', () => {
    const html = randeaza({
      ...NORMAL,
      antet_cota: 'Neplatitor',
      mentiune_in_loc_de_cifra: true,
      mentiune: MENTIUNE_NEPLATITOR,
      vat_total: '0.00',
    });
    expect(html).toContain('Cota TVA (Neplatitor)');
    expect(html).toContain(MENTIUNE_NEPLATITOR);
  });

  it('poartă tot ce cere legea pe o factură', () => {
    const html = randeaza(NORMAL);
    for (const cerut of [
      'HTM-2026-0242', // numărul
      '18.08.2026', // data emiterii
      'HardTech Motors SRL', // furnizorul
      'RO49548767', // CIF-ul lui
      'J12/1234/2024', // reg. com.
      'Ion Popescu', // clientul
      '1900101000000', // CIF/CNP client
      'RO86RZBR0000060029080609', // IBAN
      'Capital social', // L31/1990 art. 74
      'Volkswagen Passat 2021', // ce s-a vândut
      'WVWZZZ3CZME123456', // seria de şasiu
      '145200.00 RON', // total de plată
      'art. 319 alin. 29', // valabilă fără semnătură
    ]) {
      expect(html, `lipseşte de pe hârtie: ${cerut}`).toContain(cerut);
    }
  });

  it('scrie blocul de specificaţii al maşinii, rând cu rând', () => {
    const html = randeaza(NORMAL);
    expect(html).toContain('Serie motor: CZE123456');
    expect(html).toContain('Putere: 150 CP');
  });

  it('sare rubricile pe care factura nu le are', () => {
    const html = randeaza({ ...NORMAL, due_date: null, anaf_index_incarcare: null });
    expect(html).not.toContain('Termen plata');
    expect(html).not.toContain('Index incarcare ANAF');
    // Clientul din fixture n-are telefon/email — nu apar etichete goale.
    expect(html).not.toMatch(/Email:<\/span><span><\/span>/);
  });

  it('🟥 o ciornă scrie „Fără număr", nu o bandă albă şi nu un uuid', () => {
    // Aceeaşi etichetă ca pe ecran (`ETICHETA_FARA_NUMAR`). Textul trăieşte în
    // două locuri fiindcă `api/` nu importă din `src/` — paza le ţine identice.
    const dinAplicatie = readFileSync(
      path.join(RADACINA, 'src/lib/invoices/numarFactura.ts'),
      'utf8'
    );
    const dePeHartie = readFileSync(
      path.join(RADACINA, 'api/_pdf/data/fetchInvoiceData.ts'),
      'utf8'
    );
    const eticheta = dinAplicatie.match(/ETICHETA_FARA_NUMAR = '([^']+)'/)?.[1];
    expect(eticheta, 'nu găsesc eticheta în aplicaţie').toBeTruthy();
    expect(dePeHartie, 'hârtia scrie altceva decât ecranul').toContain(`return '${eticheta}';`);
    // Şi un `DRAFT-<uuid>` nu se tipăreşte brut.
    expect(dePeHartie).toMatch(/\/\^\(DRAFT\|TEST-LIVE\)-\//);
  });

  it('🟥 litera capului de tabel nu e moştenită din stilul comun', () => {
    // `shared/_styles.css` are `th, td { font-size: 10pt; border: … }`, iar un
    // selector de element bate `body`. Fără suprascriere, capul de tabel ieşea
    // mai mare decât restul facturii — văzut pe hârtia tipărită.
    const html = randeaza(NORMAL);
    expect(html).toMatch(/table\.f-linii thead th \{[^}]*font-size:\s*8pt/);
    expect(html).toMatch(/table\.f-linii thead th \{[^}]*border:\s*none/);
  });
});
