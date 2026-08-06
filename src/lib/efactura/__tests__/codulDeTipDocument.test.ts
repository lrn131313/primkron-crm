import { describe, expect, it } from 'vitest';
import { mapInvoiceToXmlData } from '../mapInvoiceToXmlData';

/**
 * Codul care spune ANAF-ului „ce fel de hârtie e asta".
 *
 * # Ce s-ar fi văzut
 *
 * Dealerul apasă „Trimite la ANAF" pe o factură de avans și primește înapoi o
 * respingere. Nu o eroare de rețea, nu „mai încearcă" — o respingere fermă, pe
 * un document care are un număr fiscal deja consumat.
 *
 * # De ce
 *
 * În nomenclatorul internațional (UNTDID 1001), **386** chiar înseamnă „factură
 * de avans". Codul e real, e corect în alte țări, și arată exact ca răspunsul
 * bun. Doar că **România nu-l acceptă**.
 *
 * Întrebat direct validatorul public ANAF, cu aceeași factură trimisă de trei
 * ori, schimbând doar codul (6 aug 2026):
 *
 *   cod 380 → `ok`
 *   cod 386 → `nok` — `BR-RO-020` : „Codul tipului facturii (BT-3) trebuie să
 *             fie unul dintre: 380, 389, 384, 381, 751"
 *   cod 389 → `ok`
 *
 * Ordinul MF 1366/2021 (RO_CIUS) restrânge lista internațională la cinci
 * coduri. 386 nu e printre ele, iar regula e de severitate **Fatal**.
 *
 * Comparație: e ca un formular internațional unde „starea civilă" acceptă zece
 * variante, dar ghișeul din România primește doar cinci. Scrii una adevărată,
 * dar neacceptată aici, și ți se întoarce hârtia.
 *
 * # 🟥 Stornoul: 381 era GREȘIT, și era greșit de mult
 *
 * Codul spunea, în comentariu, că „381 e forma pe care validatorul ANAF o
 * acceptă". **Fals.** Aceeași probă, pe o factură de stornare cu valorile
 * negative pe care le scrie chiar baza:
 *
 *     cod 381 → `nok` — `BR-CL-01` + `BR-RO-020`
 *     cod 380 → `ok`
 *     cod 384 → `ok`
 *
 * Motivul e ascuns în expresia pe care o evaluează validatorul: 381 e cod de
 * **notă de creditare** și trăiește doar într-un document `<CreditNote>`, sub
 * eticheta `<cbc:CreditNoteTypeCode>`. Aplicația generează un document
 * `<Invoice>`, unde lista permisă e alta — și 381 nu e în ea.
 *
 * Comparație: e ca și cum ai scrie numărul de la buletin în rubrica de pașaport.
 * Numărul e real, formularul e real, dar nu e rubrica lui.
 *
 * Ghidul ANAF spune exact ce trebuie: „**Facturile de stornare emise cu codul
 * 380** se emit întotdeauna cu semnul minus (cu excepția prețului net al
 * articolului, care se înregistrează întotdeauna pozitiv)". Baza face deja
 * partea grea — `create_storno_invoice` neagă cantitățile, valorile și TVA-ul,
 * ținând prețul unitar pozitiv. Doar codul era pus greșit.
 *
 * De ce n-a explodat până acum: **nu s-a emis încă niciun storno**. Prima
 * anulare de factură ar fi fost respinsă.
 *
 * # Ce face aplicația
 *
 * Factura de avans pleacă tot cu **380**, ca orice factură. Ce o face „de avans"
 * nu e codul, ci conținutul: mențiunea datei încasării avansului și, pe factura
 * finală, linia de stornare cu trimitere la ea (`cac:BillingReference`).
 *
 * # De ce contează
 *
 * Nimic nu creează încă facturi de avans. Codul greșit stătea liniștit,
 * așteptând ziua în care cineva ar fi construit fluxul. Testul ăsta îl ține pe
 * loc: dacă cineva îl „corectează" înapoi la 386 fiindcă așa scrie în
 * documentația internațională, testul cade și spune de ce.
 */

const FACTURA_MINIMA = {
  invoice_number: 'PKR-2026-000001',
  issue_date: '2026-08-06',
  due_date: null,
  currency: 'RON',
  payment_method: 'transfer',
  payment_terms: null,
  notes: null,
  supplier_name: 'Test Dealership SRL',
  supplier_cui: 'RO12345674',
  supplier_reg_com: 'J40/1234/2020',
  supplier_address: 'Strada Exemplu 10',
  supplier_city: 'Sector 1',
  supplier_county: 'București',
  supplier_phone: null,
  supplier_email: null,
  supplier_iban: 'RO49AAAA1B31007593840000',
  supplier_bank: 'Banca Exemplu',
  customer_name: 'Client Exemplu SRL',
  customer_cui: 'RO45123208',
  customer_cnp: null,
  customer_address: 'Bulevardul Clientului 5',
  customer_city: 'Cluj-Napoca',
  customer_county: 'Cluj',
  customer_phone: null,
  customer_email: null,
  total_without_vat: 100,
  vat_total: 21,
  total_with_vat: 121,
  invoice_lines: [
    {
      line_no: 1,
      description: 'Avans autoturism',
      quantity: 1,
      unit_code: 'BUC',
      unit_price: 100,
      vat_rate: 21,
      line_total: 100,
      vat_amount: 21,
    },
  ],
};

/** Cele cinci coduri pe care RO_CIUS le acceptă (OMF 1366/2021, BR-RO-020). */
const ACCEPTATE_DE_ROMANIA = ['380', '384', '389', '381', '751'];

describe('codul de tip document trimis la ANAF', () => {
  it('factura obișnuită pleacă cu 380', () => {
    const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: 'standard' });
    expect(date.invoiceTypeCode).toBe('380');
  });

  it('stornoul NU pleacă cu 381 — ANAF îl respinge într-un document `Invoice`', () => {
    const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: 'storno' });
    expect(date.invoiceTypeCode).not.toBe('381');
  });

  it('stornoul pleacă cu 380, cu valorile negative pe care le scrie baza', () => {
    const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: 'storno' });
    expect(date.invoiceTypeCode).toBe('380');
  });

  it('factura de avans NU pleacă cu 386 — România îl respinge', () => {
    const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: 'advance' });
    expect(date.invoiceTypeCode).not.toBe('386');
  });

  it('factura de avans pleacă cu 380, ca orice factură', () => {
    const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: 'advance' });
    expect(date.invoiceTypeCode).toBe('380');
  });

  it('orice tip de document folosește un cod din lista acceptată de România', () => {
    for (const tip of ['standard', 'advance', 'storno']) {
      const date = mapInvoiceToXmlData({ ...FACTURA_MINIMA, invoice_type: tip });
      expect(ACCEPTATE_DE_ROMANIA).toContain(date.invoiceTypeCode);
    }
  });
});
