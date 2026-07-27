import type { InvoiceWithLines } from '@/hooks/useInvoices';
import { esteNumarProvizoriu } from '@/lib/invoices/numarFactura';
import { cuiAreCifraDeControlValida, parseCui } from './cui';
import { codJudet, codSector } from './judete';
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

  const cuiFurnizor = parseCui(invoice.supplier_cui);
  if (cuiFurnizor.numeric == null) {
    eroare('supplier_cui', 'CUI-ul furnizorului lipsește sau nu este un CUI.', 'BR-CO-09');
  } else if (!cuiAreCifraDeControlValida(invoice.supplier_cui)) {
    eroare(
      'supplier_cui',
      `CUI-ul furnizorului (${cuiFurnizor.numeric}) are cifra de control greșită. ` +
        'ANAF respinge factura cu „CUI incorect".',
      'ERRIdentif'
    );
  }

  if (!invoice.supplier_address) {
    eroare('supplier_address', 'Adresa furnizorului este obligatorie.', 'BR-RO-070');
  }
  const judetFurnizor = codJudet(invoice.supplier_county);
  if (invoice.supplier_county && judetFurnizor == null) {
    eroare(
      'supplier_county',
      `Județul furnizorului („${invoice.supplier_county}") nu poate fi tradus într-un cod ISO 3166-2:RO.`,
      'BR-RO-060'
    );
  }
  if (!invoice.supplier_city) {
    eroare('supplier_city', 'Localitatea furnizorului este obligatorie.', 'BR-RO-070');
  } else if (
    judetFurnizor === 'RO-B' &&
    codSector(invoice.supplier_city) == null &&
    codSector(invoice.supplier_address) == null
  ) {
    eroare(
      'supplier_city',
      'Pentru București, localitatea trebuie să fie sectorul (Sector 1…6). ' +
        'Completează sectorul în oraș sau în adresă.',
      'BR-RO-100'
    );
  }

  // ── Cumpărător ────────────────────────────────────────────────────────────
  if (!invoice.customer_name) eroare('customer_name', 'Numele clientului este obligatoriu.');

  if (!invoice.customer_address) {
    eroare('customer_address', 'Adresa clientului (strada) este obligatorie.', 'BR-RO-080');
  }
  if (!invoice.customer_city) {
    eroare('customer_city', 'Localitatea clientului este obligatorie.', 'BR-RO-090');
  }

  // Persoană juridică → CUI; persoană fizică → CNP. Unul dintre ele e obligatoriu.
  const cuiClient = parseCui(invoice.customer_cui);
  if (!invoice.customer_cui && !invoice.customer_cnp) {
    eroare(
      'customer_cui',
      'Clientul are nevoie de CUI (persoană juridică) sau CNP (persoană fizică).',
      'BR-RO-120'
    );
  } else if (invoice.customer_cui) {
    if (cuiClient.numeric == null) {
      eroare('customer_cui', 'CUI-ul clientului nu este un CUI valid.', 'BR-CO-09');
    } else if (!cuiAreCifraDeControlValida(invoice.customer_cui)) {
      eroare(
        'customer_cui',
        `CUI-ul clientului (${cuiClient.numeric}) are cifra de control greșită. ` +
          'ANAF respinge factura cu „CUI cumparator incorect".',
        'ERRIdentif'
      );
    }
  }

  const judetClient = codJudet(invoice.customer_county);
  if (invoice.customer_county && judetClient == null) {
    eroare(
      'customer_county',
      `Județul clientului („${invoice.customer_county}") nu poate fi tradus într-un cod ISO 3166-2:RO.`,
      'BR-RO-110'
    );
  }

  // ── Scadență sau termen de plată (BR-CO-25) ───────────────────────────────
  if ((invoice.total_with_vat ?? 0) > 0 && !invoice.due_date && !invoice.payment_terms) {
    eroare(
      'due_date',
      'Factura are sumă de plată, deci are nevoie de scadență sau de termen de plată.',
      'BR-CO-25'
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
