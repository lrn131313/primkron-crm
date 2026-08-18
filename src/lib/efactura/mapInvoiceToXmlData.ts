/**
 * Singura traducere factură → payload XML.
 *
 * ## De ce e un modul separat
 *
 * Existau DOUĂ traduceri independente, care produceau documente diferite din
 * aceeași factură: `InvoiceDetailPage.mapInvoiceToXmlData` (ce descarcă
 * utilizatorul) și `useEfactura.buildXmlDataFromInvoice` (ce se arhivează la
 * „marchează trimis"). Difereau la codul de storno (380 vs 381), la proformă
 * (325 vs 380), la categoria de TVA pentru 0% (`E` vs `O`), la unitatea de
 * măsură, la codul de plată și la IBAN.
 *
 * Consecința nu era cosmetică: arhiva „imuabilă de audit" documenta un act care
 * nu fusese niciodată trimis. La un control fiscal, o arhivă care contrazice
 * documentul transmis e mai rea decât lipsa arhivei.
 *
 * Regula de acum: **o singură funcție**. Dacă o factură trebuie reprezentată
 * altfel într-un context, se schimbă aici, pentru toți.
 */

// Import relativ, nu prin alias `@/`: modulul trebuie să poată fi rulat și de
// `scripts/validate-efactura-xml.ts` sub tsx, în afara Vite.
import { parseBankAccounts, primaryBankAccount } from '../bankAccounts';
import { MENTIUNE_MARJA, MENTIUNE_NEPLATITOR, MENTIUNE_SCUTIT } from '../fiscal/regimMarja';
import { esteDocumentFiscal, type TipFiscal } from '../invoices/tipDocument';
import { cuiVatId } from './cui';
import type { InvoiceXmlData } from './generateInvoiceXml';
import { codJudet, codSector } from './judete';
import { codUnitateMasura } from './unitatiMasura';

/** Datele dealerului, folosite doar ca rezervă când factura n-a fotografiat un câmp. */
export interface DealershipXmlFallback {
  company_name: string;
  cui: string | null;
  reg_commerce?: string | null;
  address?: string | null;
  city?: string | null;
  county?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  email?: string | null;
  bank_accounts?: unknown;
}

/**
 * Tipul minim de care are nevoie traducerea. Deliberat structural, nu legat de
 * `InvoiceWithLines` din hooks: modulul trebuie să poată fi rulat și în afara
 * aplicației (vezi `scripts/validate-efactura-xml.ts`, care trimite XML-ul la
 * validatorul public ANAF).
 */
export interface InvoiceForXml {
  invoice_number: string;
  issue_date: string;
  due_date?: string | null;
  currency: string;
  /** Cursul înghețat la emitere. Obligatoriu când `currency` nu e RON. */
  exchange_rate_used?: number | null;
  /** `invoices.regim_marja` — factura e emisă sub regimul marjei (art. 312). */
  regim_marja?: boolean | null;
  invoice_type: string;
  payment_method?: string | null;
  payment_terms?: string | null;
  notes?: string | null;

  supplier_name: string;
  supplier_cui: string;
  supplier_reg_com?: string | null;
  supplier_address?: string | null;
  supplier_city?: string | null;
  supplier_county?: string | null;
  supplier_phone?: string | null;
  supplier_email?: string | null;
  supplier_iban?: string | null;
  supplier_bank?: string | null;

  customer_name: string;
  customer_cui?: string | null;
  customer_cnp?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  customer_county?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;

  total_without_vat: number;
  vat_total: number;
  total_with_vat: number;

  invoice_lines: Array<{
    line_no: number;
    description: string;
    quantity: number;
    unit_code: string;
    unit_price: number;
    vat_rate: number;
    line_total: number;
    vat_amount: number;
    vin?: string | null;
  }>;
}

/**
 * Codurile de tip document (BT-3, listă UNTDID 1001).
 *
 * România acceptă DOAR cinci din lista internațională — Ordinul MF 1366/2021
 * (RO_CIUS), regula `BR-RO-020`, severitate Fatal:
 * **380** (factură), **384** (factură corectată), **389** (autofactură),
 * **381** (notă de creditare), **751** (informații în scopuri contabile).
 *
 * 🟥 `storno` → **380**, NU 381. Aici comentariul de dinainte spunea că „381 e
 * forma pe care validatorul ANAF o acceptă". Fals — probat pe validatorul
 * public, cu o factură de stornare având valorile negative pe care le scrie
 * chiar `create_storno_invoice` (6 aug 2026):
 *
 *     cod 381 → nok, `BR-CL-01` + `BR-RO-020`
 *     cod 380 → ok
 *     cod 384 → ok
 *
 * Motivul stă în expresia pe care o evaluează validatorul: **381 e cod de notă
 * de creditare** și e valid doar într-un document `<CreditNote>`, sub eticheta
 * `<cbc:CreditNoteTypeCode>`. Aplicația generează un document `<Invoice>`, unde
 * lista permisă e `380 384 389 751` — fără 381. E ca și cum ai scrie numărul de
 * buletin în rubrica de pașaport: numărul e real, rubrica nu e a lui.
 *
 * Ghidul ANAF spune exact forma bună: „**Facturile de stornare emise cu codul
 * 380** se emit întotdeauna cu semnul minus (cu excepția prețului net al
 * articolului, care se înregistrează întotdeauna pozitiv)". Baza face deja
 * partea grea — `create_storno_invoice` neagă cantitățile, valorile de linie și
 * TVA-ul, păstrând prețul unitar pozitiv (BT-146). Doar codul era pus greșit.
 *
 * ⚠️ Rămâne de adăugat `cac:BillingReference` (BT-25 + BT-26) către factura
 * anulată. Validatorul NU-l cere — probat, trece și fără — dar Ghidul ANAF îl
 * cere („referințe clare la factura inițială"), iar legătura există deja în
 * bază: `invoices.original_invoice_id`.
 *
 * 🟥 `advance` → **380**, NU 386. În nomenclatorul internațional 386 chiar
 * înseamnă „factură de avans", e corect în alte țări și arată exact ca
 * răspunsul bun — dar România nu-l acceptă. Întrebat direct validatorul public
 * ANAF, aceeași factură trimisă de trei ori, schimbând doar codul (6 aug 2026):
 *
 *     cod 380 → ok
 *     cod 386 → nok, `BR-RO-020` — „trebuie să fie unul dintre: 380, 389, 384,
 *                                   381, 751"
 *     cod 389 → ok
 *
 * Ce face o factură „de avans" nu e codul, ci conținutul, iar fiecare bucată
 * are temeiul ei — verificat la sursă, nu din memorie:
 *
 *   · data încasării avansului (BT-7) — art. 319 alin. (20) lit. c): factura
 *     poartă „data livrării/prestării SAU data încasării unui avans, în măsura
 *     în care aceasta e anterioară datei emiterii";
 *   · trimiterea înapoi de pe factura finală (`cac:BillingReference`,
 *     BT-25 + BT-26) — art. 319 alin. (20) lit. r): „o referire la alte facturi
 *     sau documente emise anterior, atunci când se emit mai multe facturi ori
 *     documente pentru aceeași operațiune". Norma metodologică (pct. 95 alin.
 *     (2)) spune CUM se regularizează; litera r) spune că referirea e
 *     obligatorie. Comentariul citea doar norma — temeiul din lege lipsea.
 *
 * `proforma` NU are cod aici: proforma nu e document fiscal și nu se transmite
 * prin e-Factura. Vezi `esteDocumentFiscal()`.
 *
 * Tipul `Record<TipFiscal, string>` nu e decorativ: dacă cineva adaugă un tip
 * fiscal în `TIPURI_FISCALE`, compilatorul cere codul lui aici. Fără asta,
 * tipul nou ar pleca la ANAF cu `undefined` în locul codului UNTDID.
 */
const COD_TIP_DOCUMENT: Record<TipFiscal, string> = {
  standard: '380',
  advance: '380',
  storno: '380',
};

/** Coduri UNTDID 4461 pentru modalitatea de plată (BT-81). */
const COD_MODALITATE_PLATA: Record<string, string> = {
  transfer: '42',
  cash: '10',
  card: '48',
  cec: '20',
};

/**
 * Doar documentele fiscale pleacă la ANAF. Proforma e o ofertă de plată, nu o
 * factură — nu se raportează, iar codul 325 pe care îl punea pagina ar fi trecut
 * un document neefectuat drept unul fiscal.
 *
 * Delegare, nu a doua definiție: „se transmite la ANAF" și „intră în Total
 * facturat" sunt două consecințe ale aceluiași fapt, ținut în
 * `lib/invoices/tipDocument`.
 */
export const esteTransmisibila = esteDocumentFiscal;

/** Moneda în care ANAF cere raportată taxa. */
export const MONEDA_RAPORTARE = 'RON';

/**
 * TVA-ul în lei pentru BT-111, sau `undefined` dacă factura e deja în lei.
 *
 * Când cursul lipsește pe o factură în altă monedă, întoarce tot `undefined` —
 * intenționat. A înmulți cu un curs inventat ar produce o sumă de taxă falsă pe
 * un document fiscal; a lăsa câmpul afară produce un XML pe care ANAF îl
 * respinge citibil (`BR-RO-030`), iar `validateInvoiceForAnaf` semnalează cauza
 * reală înainte de generare.
 */
export function tvaInLei(invoice: InvoiceForXml): number | undefined {
  if (invoice.currency === MONEDA_RAPORTARE) return undefined;
  const curs = invoice.exchange_rate_used;
  if (curs == null || curs <= 0) return undefined;
  return round2(invoice.vat_total * curs);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function mapInvoiceToXmlData(
  invoice: InvoiceForXml,
  dealership?: DealershipXmlFallback | null
): InvoiceXmlData {
  // Rezervă folosită doar dacă factura n-a fotografiat contul la emitere
  // (facturi vechi). Contul principal — [0] din listă.
  const contRezerva = dealership
    ? primaryBankAccount(parseBankAccounts(dealership.bank_accounts))
    : null;

  const lines = invoice.invoice_lines.map((line) => ({
    id: line.line_no,
    description: line.description,
    quantity: line.quantity,
    unitCode: codUnitateMasura(line.unit_code),
    unitPrice: line.unit_price,
    vatRate: line.vat_rate,
    vatCategoryCode: categorieTva(line.vat_rate),
    lineTotal: line.line_total,
    vatAmount: line.vat_amount,
    vin: line.vin || undefined,
  }));

  const peCota = new Map<number, { taxable: number; tax: number }>();
  for (const line of invoice.invoice_lines) {
    const existing = peCota.get(line.vat_rate) || { taxable: 0, tax: 0 };
    existing.taxable += line.line_total;
    existing.tax += line.vat_amount;
    peCota.set(line.vat_rate, existing);
  }

  const vatBreakdown = Array.from(peCota.entries()).map(([rate, sume]) => {
    const categorie = categorieTva(rate);
    return {
      taxableAmount: sume.taxable,
      taxAmount: sume.tax,
      vatRate: rate,
      vatCategoryCode: categorie,
      // ANAF respinge o categorie `E` fără motiv (`BR-E-10`) — verificat pe
      // validatorul public, 4 aug 2026.
      taxExemptionReason: categorie === 'E' ? motivulScutirii(invoice) : undefined,
    };
  });

  const adresaFurnizor = invoice.supplier_address || dealership?.address || '';
  const judetFurnizor = codJudet(invoice.supplier_county || dealership?.county);
  const judetClient = codJudet(invoice.customer_county);

  return {
    invoiceNumber: invoice.invoice_number,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date || undefined,
    currencyCode: invoice.currency,
    taxAmountRon: tvaInLei(invoice),
    invoiceTypeCode: COD_TIP_DOCUMENT[invoice.invoice_type] ?? '380',

    supplier: {
      name: invoice.supplier_name || dealership?.company_name || '',
      // Normalizat, nu concatenat: în bază CUI-ul are deja prefixul pe
      // majoritatea rândurilor, iar `RO${cui}` producea `RORO12345678`.
      cui: cuiVatId(invoice.supplier_cui || dealership?.cui) ?? '',
      regCom: invoice.supplier_reg_com || dealership?.reg_commerce || undefined,
      address: adresaFurnizor,
      city: localitate(invoice.supplier_city || dealership?.city, adresaFurnizor, judetFurnizor),
      county: judetFurnizor ?? '',
      countryCode: 'RO',
      postalCode: dealership?.postal_code || undefined,
      phone: invoice.supplier_phone || dealership?.phone || undefined,
      email: invoice.supplier_email || dealership?.email || undefined,
      iban: invoice.supplier_iban || contRezerva?.iban || undefined,
      bank: invoice.supplier_bank || contRezerva?.bank_name || undefined,
    },

    customer: {
      name: invoice.customer_name,
      cui: cuiVatId(invoice.customer_cui) ?? undefined,
      cnp: invoice.customer_cnp || undefined,
      address: invoice.customer_address || undefined,
      city: localitate(invoice.customer_city, invoice.customer_address, judetClient) || undefined,
      county: judetClient ?? undefined,
      countryCode: 'RO',
      phone: invoice.customer_phone || undefined,
      email: invoice.customer_email || undefined,
    },

    lines,

    totals: {
      lineExtensionAmount: invoice.total_without_vat,
      taxExclusiveAmount: invoice.total_without_vat,
      taxInclusiveAmount: invoice.total_with_vat,
      payableAmount: invoice.total_with_vat,
    },

    vatBreakdown,

    paymentMeansCode: invoice.payment_method
      ? COD_MODALITATE_PLATA[invoice.payment_method.toLowerCase()]
      : undefined,
    paymentNote: invoice.payment_terms || undefined,
    note: invoice.notes || undefined,
  };
}

/**
 * De ce n-are TVA factura asta — textul care ajunge în `<cbc:TaxExemptionReason>`.
 *
 * Trei motive, în ordinea în care se exclud:
 *
 *   1. **Regimul marjei** (art. 312) — maşină second-hand cumpărată fără TVA
 *      deductibil. Taxa există, dar e pe marjă, între dealer şi stat.
 *   2. **Firma nu e înregistrată în scopuri de TVA** (art. 310) — atunci nici
 *      n-are voie să scrie TVA pe factură.
 *   3. Altceva — o scutire despre care programul nu ştie mai mult.
 *
 * Pentru cazul 2 nu se citeşte `notes` ca text liber: se compară cu constanta
 * pe care o scrie chiar baza (`regimul_de_tva_al_facturii`). Un câmp editabil de
 * dealer n-are ce căuta nefiltrat într-un act fiscal care pleacă la ANAF.
 *
 * 🟥 Înainte, orice factură cu cotă zero care nu era la marjă primea
 * „Operaţiune scutită de TVA" — un text care trece validarea, dar nu spune
 * NIMIC despre motiv. Probat pe validatorul public (18 aug 2026): şi textul
 * care citează art. 310 e acceptat, deci nu există motiv să rămână vag.
 */
function motivulScutirii(invoice: InvoiceForXml): string {
  if (invoice.regim_marja === true) return MENTIUNE_MARJA;
  if (invoice.notes === MENTIUNE_NEPLATITOR) return MENTIUNE_NEPLATITOR;
  return MENTIUNE_SCUTIT;
}

/**
 * Categoria de TVA (BT-151, listă UNTDID 5305).
 *
 * Cele două traduceri vechi dădeau `E` și `O` pentru aceeași cotă zero — coduri
 * cu înțelesuri diferite (`E` = scutit cu drept de deducere, `O` = în afara
 * sferei TVA). Se folosește `E`, iar motivul scutirii e obligatoriu și se emite
 * din generator.
 */
function categorieTva(cota: number): string {
  return cota > 0 ? 'S' : 'E';
}

/**
 * Localitatea (BT-37 / BT-52).
 *
 * Regula **BR-RO-100** (vânzător) și perechea ei pentru cumpărător: dacă țara e
 * `RO` și județul e `RO-B` (București), localitatea trebuie să fie din lista
 * SECTOR-RO — `SECTOR1`…`SECTOR6`. „București" acolo pică validarea.
 *
 * Sectorul se caută în oraș ȘI în adresă, fiindcă dealerii îl scriu în oricare
 * din ele („Sector 1" în oraș, sau „Str. X nr. 10, sector 1" în adresă).
 */
function localitate(
  oras: string | null | undefined,
  adresa: string | null | undefined,
  judet: string | null
): string {
  if (judet !== 'RO-B') return oras ?? '';
  return codSector(oras) ?? codSector(adresa) ?? oras ?? '';
}
