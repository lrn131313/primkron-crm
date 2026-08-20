import type { SupabaseClient } from '@supabase/supabase-js';
import { urlToBase64 } from '../utils/image-loader.js';

/**
 * Factura, aşa cum ajunge pe hârtie.
 *
 * # Ce se ia de pe FACTURĂ şi ce din firma vie
 *
 * Aproape tot vine din POZA îngheţată la emitere (`supplier_*`, `customer_*`,
 * sumele, liniile). Aşa trebuie: o factură din iunie retipărită în decembrie
 * n-are voie să iasă cu adresa de azi.
 *
 * 🟥 Trei lucruri NU sunt în poză şi se citesc din firma vie — logo-ul,
 * capitalul social şi conturile bancare. Sunt exact cele pe care le citeşte şi
 * previzualizarea de pe ecran, deci hârtia nu spune altceva decât ecranul. Ele
 * ar trebui îngheţate pe factură la emitere; până atunci, o factură veche
 * retipărită arată capitalul social de ACUM. Notat, nu ascuns.
 *
 * # Menţiunea obligatorie nu se scrie aici
 *
 * `invoices.notes` poartă deja menţiunea cerută de lege, compusă de bază
 * (`regimul_de_tva_al_facturii`): art. 312 pentru regimul marjei, art. 310 pentru
 * o firmă neplătitoare de TVA. Şablonul o TIPĂREŞTE, nu o compune — altfel
 * acelaşi text ar trăi în al treilea loc şi s-ar despărţi de celelalte două.
 */
export interface InvoiceLinePdf {
  line_no: number;
  /** Numele maşinii pe primul rând, specificaţiile pe următoarele. */
  nume: string;
  specificatii: string[];
  /** Doar pentru facturile VECHI, fără bloc de specificaţii în descriere. */
  serie_sasiu: string | null;
  unit_code: string;
  quantity: number;
  unit_price: string;
  line_total: string;
  vat_amount: string;
}

export interface InvoicePdfData {
  invoice: {
    invoice_number: string;
    tip_eticheta: string;
    issue_date: string;
    due_date: string | null;
    moneda: string;
    /** „21% - Normala", „TVA Inclus" sau „Neplatitor" — se anunţă SUS. */
    antet_cota: string;
    /**
     * Adevărat când în coloana de TVA stă MENŢIUNEA, nu o cifră. Se întâmplă
     * pentru amândouă regimurile fără TVA: marjă (art. 312) şi firmă
     * neplătitoare (art. 310).
     */
    mentiune_in_loc_de_cifra: boolean;
    mentiune: string | null;
    total_without_vat: string;
    vat_total: string;
    total_with_vat: string;
    anaf_index_incarcare: string | null;
  };
  supplier: {
    name: string;
    reg_com: string | null;
    cui: string | null;
    adresa: string | null;
    /** Conturile firmei VII; dacă n-are niciunul, cel îngheţat pe factură. */
    conturi: Array<{ eticheta: string; iban: string }>;
    phone: string | null;
    email: string | null;
    /** Obligatoriu pe documentele unui SRL — L31/1990 art. 74. */
    capital_social: string | null;
    logo_base64: string | null;
  };
  customer: {
    name: string;
    cif_cnp: string | null;
    adresa: string | null;
    county: string | null;
    email: string | null;
    phone: string | null;
  };
  lines: InvoiceLinePdf[];
  /** Pentru numele fişierului descărcat (`numeDeFisier`). */
  car: { make: string | null; model: string | null } | null;
}

/**
 * Cifrele se scriu GOALE, fără monedă şi fără separator de mii — exact ca pe
 * facturile reale HTM 0230/0242, unde moneda e anunţată o dată, în capul
 * coloanei. (Şi ocoleşte capcana cu spaţiul insecabil pe care-l pune `Intl`.)
 */
/**
 * Menţiunea regimului de marjă, scrisă a doua şi ultima oară.
 *
 * Trăieşte deja în bază (`regimul_de_tva_al_facturii`) şi în
 * `src/lib/fiscal/regimMarja.ts`. Aici e nevoie fiindcă `api/` nu importă din
 * `src/` — fiecare import umflă funcţia Vercel, iar planul are limită de 12,
 * aceeaşi socoteală ca la `CONTRACT_PDF_SIGNED_URL_TTL_SECONDS`.
 *
 * Paza care le ţine identice: `api/_pdf/__tests__/mentiuneaMarjeiPeHartie.test.ts`
 * citeşte amândouă fişierele şi cade dacă textele se despart.
 */
const MENTIUNE_MARJA_PE_HARTIE =
  'Regim special conform art. 312 regimul marjei - bunuri second-hand';

function nr(v: number | string | null | undefined): string {
  return Number(v ?? 0).toFixed(2);
}

/** Un cont bancar aşa cum stă îngheţat pe factură. */
interface ContInghetat {
  iban?: string | null;
  currency?: string | null;
}

/**
 * Conturile de tipărit, în ordinea în care le-a pus firma.
 *
 * Eticheta poartă moneda doar dacă o ştim: „IBAN (RON):" pe un cont care spune
 * RON, „IBAN:" pe unul care nu spune nimic. Nu se ghiceşte — un IBAN nu-şi
 * poartă moneda în cifre, iar un cont etichetat greşit trimite banii pe drumul
 * scump.
 */
export function conturileDePeFactura(
  lista: unknown,
  ibanVechi: string | null | undefined
): Array<{ eticheta: string; iban: string }> {
  const conturi = Array.isArray(lista) ? (lista as ContInghetat[]) : [];
  const dinLista = conturi
    .filter((c) => typeof c?.iban === 'string' && c.iban.trim() !== '')
    .map((c) => ({
      eticheta: c.currency ? `IBAN (${c.currency}):` : 'IBAN:',
      iban: (c.iban as string).trim(),
    }));
  if (dinLista.length > 0) return dinLista;
  return ibanVechi ? [{ eticheta: 'IBAN:', iban: ibanVechi }] : [];
}

export async function fetchInvoiceData(
  supabase: SupabaseClient,
  invoiceId: string,
  dealershipId: string
): Promise<InvoicePdfData> {
  const { data: invoice, error } = await supabase
    .from('invoices')
    .select(
      `id, invoice_number, invoice_type, issue_date, due_date, currency, regim_marja, notes,
       total_without_vat, vat_total, total_with_vat, anaf_index_incarcare,
       supplier_name, supplier_reg_com, supplier_cui, supplier_address, supplier_city,
       supplier_county, supplier_iban, supplier_bank, supplier_bank_accounts,
       supplier_phone, supplier_email,
       supplier_capital_social, supplier_logo_url,
       customer_name, customer_cui, customer_cnp, customer_address, customer_county,
       customer_email, customer_phone,
       invoice_lines(line_no, description, unit_code, quantity, unit_price, vat_rate, line_total, vat_amount, vin),
       sales:sale_id(cars:car_id(make, model))`
    )
    .eq('id', invoiceId)
    .eq('dealership_id', dealershipId)
    .is('deleted_at', null)
    .single();

  if (error) throw new Error(`Eroare la încărcarea facturii: ${error.message}`);
  if (!invoice) throw new Error('Factura nu a fost găsită.');

  // 🟥 Sigla, capitalul social şi conturile se citeau AICI, din firma VIE — deci
  // o factură din iunie se retipărea în decembrie cu cifra şi sigla de ACUM.
  // Acum vin din POZA de pe factură, ca restul antetului. Singurul lucru care
  // mai iese din factură e imaginea în sine, adusă după adresa îngheţată.
  const logoBase64 = invoice.supplier_logo_url
    ? await urlToBase64(invoice.supplier_logo_url)
    : null;

  const brute = (invoice.invoice_lines ?? []) as Array<{
    line_no: number;
    description: string | null;
    unit_code: string | null;
    quantity: number | null;
    unit_price: number | null;
    vat_rate: number | null;
    line_total: number | null;
    vat_amount: number | null;
    vin: string | null;
  }>;

  const lines: InvoiceLinePdf[] = brute
    .slice()
    .sort((a, b) => a.line_no - b.line_no)
    .map((l) => {
      const randuri = (l.description ?? '').split('\n').filter((r) => r.trim() !== '');
      const [nume, ...specificatii] = randuri;
      return {
        line_no: l.line_no,
        nume: nume ?? l.description ?? '',
        specificatii,
        // Se scrie doar dacă descrierea n-o conţine deja, altfel ar apărea de
        // două ori pe aceeaşi hârtie.
        serie_sasiu: l.vin && !(l.description ?? '').includes(l.vin) ? l.vin : null,
        unit_code: l.unit_code ?? '',
        quantity: l.quantity ?? 0,
        unit_price: nr(l.unit_price),
        line_total: nr(l.line_total),
        vat_amount: nr(l.vat_amount),
      };
    });

  const moneda = (invoice.currency ?? 'RON').toUpperCase();
  const esteMarja = invoice.regim_marja === true;
  const faraTva = Number(invoice.vat_total ?? 0) === 0;
  const mentiune = (invoice.notes ?? '').trim() || null;

  // Menţiunea ţine locul cifrei doar când NU există TVA de arătat. O factură cu
  // TVA n-are ce scutire să anunţe — iar măsurat pe 18 aug 2026, nicio factură
  // din bază cu TVA nu poartă notă.
  const mentiuneInLocDeCifra = esteMarja || (faraTva && mentiune !== null);

  const cotaAfisata = brute.find((l) => Number(l.vat_rate ?? 0) > 0)?.vat_rate ?? null;

  // Conturile ÎNGHEŢATE pe factură — toate, de pe 20 aug 2026: „Pe factura vor
  // aparea ambele conturi bancare." Lista vie a firmei nu se citeşte niciodată
  // aici: o factură din august se retipăreşte în decembrie cu conturile din
  // august.
  //
  // Facturile de dinainte n-au lista, doar cele două rubrici vechi. Un act emis
  // nu se rescrie, deci se citesc ele.
  const conturi = conturileDePeFactura(invoice.supplier_bank_accounts, invoice.supplier_iban);

  const masina = ((invoice.sales as { cars?: { make: string; model: string } | null } | null)
    ?.cars ?? null) as { make: string; model: string } | null;

  return {
    invoice: {
      invoice_number: numarDeTiparit(invoice.invoice_number),
      tip_eticheta: etichetaTipului(invoice.invoice_type),
      issue_date: dataRo(invoice.issue_date),
      due_date: invoice.due_date ? dataRo(invoice.due_date) : null,
      moneda,
      antet_cota: esteMarja
        ? 'TVA Inclus'
        : mentiuneInLocDeCifra
          ? 'Neplatitor'
          : `${cotaAfisata ?? 0}% - Normala`,
      mentiune_in_loc_de_cifra: mentiuneInLocDeCifra,
      // `?? MENTIUNE_MARJA` nu e o plasă pentru un caz imposibil: menţiunea
      // art. 312 e CERUTĂ pe document (art. 312 alin. 12). Dacă un rând vechi
      // n-a apucat-o în `notes`, hârtia trebuie s-o poarte oricum — altfel
      // documentul nu spune sub ce regim s-a emis. Textul e scris aici pentru a
      // doua şi ultima oară în `api/` (Postgres nu poate importa din
      // TypeScript, iar `api/` nu importă din `src/`); paza care le ţine la fel
      // e `api/_pdf/__tests__/mentiuneaMarjeiPeHartie.test.ts`.
      mentiune: esteMarja ? (mentiune ?? MENTIUNE_MARJA_PE_HARTIE) : mentiune,
      total_without_vat: nr(invoice.total_without_vat),
      vat_total: nr(invoice.vat_total),
      total_with_vat: nr(invoice.total_with_vat),
      anaf_index_incarcare: invoice.anaf_index_incarcare ?? null,
    },
    supplier: {
      name: invoice.supplier_name ?? '',
      reg_com: invoice.supplier_reg_com ?? null,
      cui: invoice.supplier_cui ?? null,
      adresa:
        [invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
          .filter(Boolean)
          .join(', ') || null,
      conturi,
      phone: invoice.supplier_phone ?? null,
      email: invoice.supplier_email ?? null,
      capital_social:
        invoice.supplier_capital_social != null ? String(invoice.supplier_capital_social) : null,
      logo_base64: logoBase64,
    },
    customer: {
      name: invoice.customer_name ?? '',
      cif_cnp: invoice.customer_cui ?? invoice.customer_cnp ?? null,
      adresa: invoice.customer_address ?? null,
      county: invoice.customer_county ?? null,
      email: invoice.customer_email ?? null,
      phone: invoice.customer_phone ?? null,
    },
    lines,
    car: masina,
  };
}

/** `2026-08-18` → `18.08.2026`, fără să treacă prin `Date` (fus orar). */
function dataRo(zi: string): string {
  const [a, l, z] = zi.slice(0, 10).split('-');
  return `${z}.${l}.${a}`;
}

/**
 * Ce scrie în banda portocalie, în locul numărului.
 *
 * 🟥 O ciornă are `invoice_number = ''` (drumul din ecran) sau
 * `DRAFT-<uuid>` (declanşatorul). Prima ieşea ca o bandă ALBĂ — arăta a hârtie
 * stricată, nu a ciornă. A doua ar fi tipărit 40 de caractere de uuid pe un
 * document care ajunge la client.
 *
 * Se scrie acelaşi lucru ca pe ecran: „Fără număr". Textul e copiat din
 * `src/lib/invoices/numarFactura.ts` (`ETICHETA_FARA_NUMAR`) fiindcă `api/` nu
 * importă din `src/`; paza care le ţine identice e în
 * `api/_pdf/__tests__/hartiaFacturiiPeTreiRegimuri.test.ts`.
 */
function numarDeTiparit(numar: string | null): string {
  const n = (numar ?? '').trim();
  if (n === '' || /^(DRAFT|TEST-LIVE)-/.test(n)) return 'Fără număr';
  return n;
}

function etichetaTipului(tip: string | null): string {
  switch (tip) {
    case 'proforma':
      return 'Proforma';
    case 'advance':
      return 'Factura avans';
    case 'storno':
      return 'Factura storno';
    default:
      return 'Factura';
  }
}
