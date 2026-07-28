import type { InvoiceWithLines } from '@/hooks/useInvoices';
import { esteNumarProvizoriu } from '@/lib/invoices/numarFactura';
import { verificaIdentitateaCumparatorului } from './identitateCumparator';
import { verificaIdentitateaFurnizorului } from './identitateFurnizor';
import { esteTransmisibila } from './mapInvoiceToXmlData';

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
  /** Codul regulii ANAF, când verificarea oglindește una. Se arată utilizatorului. */
  regula?: string;
}

/**
 * Verifică o factură ÎNAINTE de a o trimite la ANAF.
 *
 * ## De unde vin regulile
 *
 * Nu din interpretarea unui ghid: din răspunsurile efective ale validatorului
 * public ANAF (`POST https://webservicesp.anaf.ro/prod/FCTEL/rest/validare/FACT1`),
 * pe facturile reale din această bază. Fiecare verificare de mai jos poartă
 * codul regulii pe care ANAF a raportat-o.
 *
 * Rostul e simplu: un dealer care află de la ANAF că i-a lipsit adresa
 * cumpărătorului a pierdut deja un drum. Verificările astea îi spun înainte.
 *
 * `scripts/validate-efactura-xml.ts` rulează validarea REALĂ și rămâne sursa de
 * adevăr — fișierul de față e doar oglinda ei locală, ca să nu depindem de rețea
 * pentru feedback imediat.
 */
export function validateInvoiceForAnaf(invoice: InvoiceWithLines): ValidationError[] {
  const errors: ValidationError[] = [];
  const linii = invoice.invoice_lines || [];

  const eroare = (field: string, message: string, regula?: string) =>
    errors.push({ field, message, severity: 'error', regula });
  const avertisment = (field: string, message: string, regula?: string) =>
    errors.push({ field, message, severity: 'warning', regula });

  // ── Tipul documentului ────────────────────────────────────────────────────
  // Proforma nu e document fiscal. Pagina o lăsa să genereze XML cu codul 325,
  // adică trecea o ofertă de plată drept factură.
  if (!esteTransmisibila(invoice.invoice_type)) {
    eroare(
      'invoice_type',
      'Proforma nu este document fiscal și nu se transmite prin e-Factura. Emite factura finală.'
    );
  }

  // ── Numărul facturii (BT-1) ───────────────────────────────────────────────
  // `!invoice.invoice_number` trecea cu `DRAFT-<uuid>`, fiindcă e truthy.
  const numar = (invoice.invoice_number ?? '').trim();
  if (numar === '') {
    eroare('invoice_number', 'Numărul facturii este obligatoriu.', 'BR-02');
  } else if (esteNumarProvizoriu(numar)) {
    eroare(
      'invoice_number',
      `„${numar}" este un substituent generat automat, nu un număr de factură. ` +
        'Apasă „Emite factura" ca să primească numărul din seria fiscală ' +
        '(seriile se configurează în Setări → Documente → Serii numerotare).',
      'BR-RO-010'
    );
  }

  // ── Furnizor ──────────────────────────────────────────────────────────────
  if (!invoice.supplier_name) eroare('supplier_name', 'Numele furnizorului este obligatoriu.');

  // Aceleaşi reguli rulează şi în Setări → Firmă, unde se şi REPARĂ. Erau
  // scrise aici, deci apăreau doar la trimiterea fiecărei facturi — de N ori,
  // pentru o problemă care se rezolvă o dată, în profilul firmei.
  for (const e of verificaIdentitateaFurnizorului({
    cui: invoice.supplier_cui,
    address: invoice.supplier_address,
    city: invoice.supplier_city,
    county: invoice.supplier_county,
  })) {
    errors.push({ ...e, field: `supplier_${e.field}` });
  }

  // ── Cumpărător ────────────────────────────────────────────────────────────
  if (!invoice.customer_name) eroare('customer_name', 'Numele clientului este obligatoriu.');

  // Aceleaşi reguli rulează şi pe fişa clientului, unde se şi repară.
  // `customer_type: null` — factura poartă ambele coloane fără să spună ce tip
  // a fost clientul, deci regula slăbeşte exact cât spune BR-RO-120.
  for (const e of verificaIdentitateaCumparatorului({
    customer_type: null,
    cui: invoice.customer_cui,
    cnp: invoice.customer_cnp,
    street: invoice.customer_address,
    city: invoice.customer_city,
    county: invoice.customer_county,
  })) {
    errors.push({ ...e, field: `customer_${e.field}` });
  }

  // ── Scadență sau termen de plată (BR-CO-25) ───────────────────────────────
  if ((invoice.total_with_vat ?? 0) > 0 && !invoice.due_date && !invoice.payment_terms) {
    eroare(
      'due_date',
      'Factura are sumă de plată, deci are nevoie de scadență sau de termen de plată.',
      'BR-CO-25'
    );
  }

  // ── Cursul de schimb pe facturile în altă monedă (BR-RO-030) ──────────────
  // ANAF cere TVA-ul raportat și în lei pe orice factură non-RON. Fără cursul
  // înghețat la emitere, suma aia nu se poate calcula onest, iar XML-ul iese
  // respins de Schematron — verificat contra validatorului public.
  if (invoice.currency !== 'RON' && invoice.exchange_rate_used == null) {
    eroare(
      'exchange_rate_used',
      `Factura e în ${invoice.currency}, deci ANAF cere și TVA-ul în lei. Lipsește cursul de la data emiterii.`,
      'BR-RO-030'
    );
  }

  // ── Linii ─────────────────────────────────────────────────────────────────
  if (linii.length === 0) {
    eroare(
      'lines',
      'Factura trebuie să aibă cel puțin o linie — fără ea nu există „cantitatea și denumirea bunurilor livrate".',
      'BR-16'
    );
  }

  for (const line of linii) {
    if (line.quantity <= 0) {
      eroare(`line_${line.line_no}`, `Linia ${line.line_no}: cantitate invalidă.`);
    }
    if (line.unit_price < 0) {
      eroare(`line_${line.line_no}`, `Linia ${line.line_no}: preț unitar negativ.`);
    }

    const asteptat = line.quantity * line.unit_price - (line.discount_amount || 0);
    if (Math.abs(asteptat - line.line_total) > 0.02) {
      avertisment(
        `line_${line.line_no}`,
        `Linia ${line.line_no}: totalul nu iese din cantitate × preț.`
      );
    }
  }

  // ── Aritmetica antetului (BR-CO-10, BR-CO-15) ─────────────────────────────
  // Antetul NU e o valoare independentă: e suma liniilor. Facturile create de
  // trigger aveau antetul scris separat de linii și picau exact aici.
  const sumaLinii = linii.reduce((s, l) => s + (l.line_total || 0), 0);
  const sumaTva = linii.reduce((s, l) => s + (l.vat_amount || 0), 0);

  if (linii.length > 0 && Math.abs(sumaLinii - invoice.total_without_vat) > 0.02) {
    eroare(
      'total_without_vat',
      `Totalul fără TVA (${invoice.total_without_vat}) nu e suma liniilor (${sumaLinii.toFixed(2)}).`,
      'BR-CO-10'
    );
  }
  if (linii.length > 0 && Math.abs(sumaTva - invoice.vat_total) > 0.02) {
    eroare('vat_total', 'Totalul TVA nu e suma TVA-ului de pe linii.', 'BR-CO-14');
  }
  if (Math.abs(invoice.total_without_vat + invoice.vat_total - invoice.total_with_vat) > 0.02) {
    eroare('total_with_vat', 'Total cu TVA ≠ Total fără TVA + TVA.', 'BR-CO-15');
  }

  // ── Reguli comerciale, nu de schemă ───────────────────────────────────────
  if (invoice.payment_method === 'cash' && invoice.total_with_vat > 10000) {
    avertisment('payment_method', 'Plafon numerar depășit (>10.000 RON). Legea 70/2015.');
  }

  if (invoice.anaf_status === 'sent' || invoice.anaf_status === 'accepted') {
    eroare('anaf_status', 'Factura a fost deja trimisă la ANAF.');
  }

  return errors;
}
