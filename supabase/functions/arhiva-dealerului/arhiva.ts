// Arhiva dealerului — partea care se poate proba.
//
// Aici stă tot ce se poate socoti fără să atingi baza sau depozitul de fişiere:
// cum arată un CSV, cum se cheamă bucăţile, ce scrie în „CITESTE-MA.txt" şi
// unde se taie arhiva când nu încape într-un fişier. `index.ts` rămâne doar
// mecanica: ce se citeşte, ce se urcă, ce se notează.
//
// Fişierul n-are NICIUN import din Deno, tocmai ca să poată fi probat de suita
// obişnuită (`npx vitest run`). Funcţiile de margine nu intră nici în `tsc`,
// nici în teste, dacă nu le desparţi aşa.

/** Cât încape într-o bucată, măsurat NEcomprimat. */
export const PLAFON_BUCATA = 25 * 1024 * 1024;

/**
 * Depozitele care nu sunt ale dealerului. Listă de EXCLUDERE, nu de includere:
 * dacă apare mâine un depozit nou şi uităm de el, intră în arhivă degeaba — o
 * pagubă de câţiva kilobaiţi. Dacă am fi ţinut o listă de includere, un depozit
 * uitat ar fi însemnat fişierele dealerului lipsă din arhivă, fără ca nimeni
 * să observe.
 */
export const DEPOZITE_STRAINE = ['primkron-assets', 'arhive-dealeri'];

/** Straturile pe care arhiva le are astăzi. */
export const STRATURI = ['date', 'fisiere', 'documente'] as const;
export type Strat = (typeof STRATURI)[number];

export interface Intrare {
  /** Calea în interiorul arhivei, ex. `date/cars.csv`. */
  nume: string;
  /** Cât ocupă, în octeţi, aşa cum stă (necomprimat). */
  marime: number;
}

// ── Nume şi căi ────────────────────────────────────────────────────────────

/**
 * Curăţă un text ca să poată fi nume de fişier oriunde.
 *
 * Diacriticele se scot: numele trece prin antet HTTP, prin sisteme de fişiere
 * diferite şi prin arhivele de e-mail. „Ș" ajunge o dată „S", altă dată „?".
 */
export function curataNume(text: string): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

/** `2026-08-12` din orice clipă. */
export function ziua(clipa: string | Date): string {
  const d = typeof clipa === 'string' ? new Date(clipa) : clipa;
  return d.toISOString().slice(0, 10);
}

/**
 * Numele sub care ajunge bucata pe calculatorul dealerului.
 *
 * Owner, 12 aug 2026: „să ştim a cui e arhiva pe bază de CUI, nume, id
 * dealership". Id-ul stă în cale, CUI-ul şi numele în numele fişierului — aşa
 * arhiva se recunoaşte şi după ce a fost mutată din contul lui pe un stick.
 */
export function numeleBucatii(
  cui: string | null,
  denumire: string | null,
  ciclu: string | Date,
  nr: number,
  total: number
): string {
  const bucati = ['PrimKron-arhiva', curataNume(cui ?? ''), curataNume(denumire ?? ''), ziua(ciclu)]
    .filter((x) => x !== '')
    .join(' - ');
  const parte = total > 1 ? ` - partea ${nr} din ${total}` : '';
  return `${bucati}${parte}.zip`;
}

/**
 * Calea în depozit. Începe cu id-ul firmei, ca toate celelalte depozite —
 * aşa regula de acces se poate citi dintr-o privire.
 */
export function caleaBucatii(dealershipId: string, ciclu: string | Date, nr: number): string {
  return `${dealershipId}/${ziua(ciclu)}/partea-${String(nr).padStart(2, '0')}.zip`;
}

// ── CSV ────────────────────────────────────────────────────────────────────

function celula(valoare: unknown): string {
  if (valoare === null || valoare === undefined) return '';
  const text =
    typeof valoare === 'object' ? JSON.stringify(valoare) : String(valoare as string | number);
  // Ghilimele, virgule şi rânduri noi trebuie închise între ghilimele, iar
  // ghilimelele dinăuntru se dublează. Aşa cere RFC 4180 şi aşa citeşte Excel.
  return /["\n\r,]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Rândurile bazei, ca fişier care se deschide în Excel.
 *
 * 🟥 Primul rând e `sep=,`. Nu e o greşeală: Excel pe calculator românesc
 * desparte implicit după punct-şi-virgulă, aşa că un CSV cu virgule i-ar
 * ajunge dealerului cu toate coloanele lipite într-una singură. `sep=,` îi
 * spune lui Excel cum să taie, indiferent de setările din Windows.
 *
 * Cine citeşte fişierul cu un program vede rândul ăsta ca gunoi — de aceea
 * arhiva are ŞI o copie JSON, care e curată şi păstrează câmpurile compuse pe
 * care CSV-ul le turteşte.
 */
export function caCsv(randuri: Record<string, unknown>[]): string {
  if (randuri.length === 0) return 'sep=,\n';

  const coloane: string[] = [];
  for (const r of randuri) {
    for (const k of Object.keys(r)) if (!coloane.includes(k)) coloane.push(k);
  }

  const linii = [coloane.map(celula).join(',')];
  for (const r of randuri) linii.push(coloane.map((c) => celula(r[c])).join(','));
  return `sep=,\n${linii.join('\n')}\n`;
}

// ── Documentele tipăribile ─────────────────────────────────────────────────

export interface DocumentDeTiparit {
  numar: string | null;
  tip: string | null;
  data: string | null;
  corp_html: string | null;
}

const CSS_TIPAR = `
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: Georgia, 'Times New Roman', serif; font-size: 11pt;
         line-height: 1.5; color: #111; max-width: 178mm; margin: 0 auto; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #999; padding: 4px 6px; vertical-align: top; }
  .primkron-antet { border-bottom: 1px solid #ccc; margin-bottom: 12mm;
                    padding-bottom: 4mm; font-family: Arial, sans-serif;
                    font-size: 9pt; color: #555; }
  @media print { .primkron-antet { display: none; } }
`;

function scapaHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Un document al dealerului, ca pagină de sine stătătoare.
 *
 * Corpul e cel ÎNGHEŢAT la generare (`contracts.body_html`) — adică exact ce a
 * semnat clientul, nu ce ar ieşi azi din şabloanele de acum. Se deschide în
 * orice navigator şi se tipăreşte (Ctrl+P → „Salvează ca PDF").
 *
 * Antetul cu numărul documentului nu se tipăreşte: pe hârtia clientului n-are
 * ce căuta un chenar pus de noi.
 */
export function documentPrintabil(doc: DocumentDeTiparit): string {
  const titlu = [doc.numar, doc.tip].filter((x) => x && x !== '').join(' — ') || 'Document';
  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<title>${scapaHtml(titlu)}</title>
<style>${CSS_TIPAR}</style>
</head><body>
<div class="primkron-antet">${scapaHtml(titlu)}${doc.data ? ` · ${scapaHtml(doc.data)}` : ''}</div>
${doc.corp_html ?? '<p>Documentul nu are corp salvat.</p>'}
</body></html>
`;
}

/** Numele fişierului unui document în arhivă. */
export function numeleDocumentului(doc: DocumentDeTiparit, id: string): string {
  const bucati = [doc.numar, doc.tip].map((x) => curataNume(x ?? '')).filter((x) => x !== '');
  const nume = bucati.length > 0 ? bucati.join(' - ') : `document-${id.slice(0, 8)}`;
  return `${nume}.html`;
}

// ── Împărţirea în bucăţi ───────────────────────────────────────────────────

/**
 * Taie lista de intrări în bucăţi care încap la încărcare.
 *
 * 🟥 Măsurat pe 12 aug 2026: plafonul proiectului e 50 MB pe fişier. Tăiem la
 * 25 MB NEcomprimat, deci bucata comprimată rămâne cu mult sub plafon şi
 * memoria funcţiei nu se umple.
 *
 * O intrare mai mare decât plafonul pleacă SINGURĂ, în bucata ei. Mai bine o
 * bucată care s-ar putea să nu încapă şi despre care aflăm pe loc, decât un
 * fişier tăcut lipsă din arhivă.
 */
export function imparteInBucati<T extends Intrare>(intrari: T[], plafon = PLAFON_BUCATA): T[][] {
  const bucati: T[][] = [];
  let curenta: T[] = [];
  let cat = 0;

  for (const intrare of intrari) {
    if (curenta.length > 0 && cat + intrare.marime > plafon) {
      bucati.push(curenta);
      curenta = [];
      cat = 0;
    }
    curenta.push(intrare);
    cat += intrare.marime;
  }
  if (curenta.length > 0) bucati.push(curenta);
  return bucati;
}

// ── CITESTE-MA.txt ─────────────────────────────────────────────────────────

export interface RezumatArhiva {
  denumire: string | null;
  cui: string | null;
  ciclu: string | Date;
  mese: number;
  randuri: number;
  fisiere: number;
  documente: number;
  facturi: number;
  bucati: number;
  lipsuri: string[];
}

/** Data, aşa cum o scrie un om: „12 august 2026". */
export function dataRomaneste(clipa: string | Date): string {
  const luni = [
    'ianuarie',
    'februarie',
    'martie',
    'aprilie',
    'mai',
    'iunie',
    'iulie',
    'august',
    'septembrie',
    'octombrie',
    'noiembrie',
    'decembrie',
  ];
  const d = typeof clipa === 'string' ? new Date(clipa) : clipa;
  return `${d.getUTCDate()} ${luni[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function citesteMa(r: RezumatArhiva): string {
  const expira = new Date(
    (typeof r.ciclu === 'string' ? new Date(r.ciclu) : r.ciclu).getTime() + 90 * 86400000
  );

  const lipsuri =
    r.lipsuri.length > 0
      ? `\nCE NU E ÎN ARHIVĂ\n${'-'.repeat(60)}\n${r.lipsuri.map((x) => `  · ${x}`).join('\n')}\n`
      : '';

  return `ARHIVA DATELOR — ${r.denumire ?? 'firma dumneavoastră'}${r.cui ? ` (CUI ${r.cui})` : ''}
${'='.repeat(60)}

Făcută de PrimKron. Cuprinde munca dumneavoastră din aplicaţie: stocul de
maşini, clienţii şi lead-urile, test drive-urile, vânzările, facturile,
documentele, service-ul, sarcinile şi şabloanele pe care vi le-aţi făcut.

NU cuprinde cifrele interne de performanţă ale agenţilor, setările tehnice ale
contului, mesajele de echipă şi datele abonamentului dumneavoastră la PrimKron.
Alea sunt schelăria aplicaţiei, nu munca dumneavoastră.
${r.bucati > 1 ? `Arhiva are ${r.bucati} bucăţi. Dezarhivaţi-le pe toate în acelaşi folder.\n` : ''}
CE E ÎN FIECARE FOLDER
${'-'.repeat(60)}

  date/         Un fişier CSV de fiecare fel de informaţie (maşini, clienţi,
                contracte...). Se deschid în Excel: ${r.mese} fişiere,
                ${r.randuri} rânduri cu totul.
                Primul rând scrie „sep=," — e pentru Excel, ca să despartă
                coloanele corect. Nu-l ştergeţi.

  date-json/    Aceleaşi informaţii, în format JSON. Sunt pentru cine le mută
                într-un alt program: păstrează şi câmpurile compuse, pe care
                CSV-ul le turteşte într-un singur text.

  fisiere/      Tot ce aţi încărcat: poze de maşini, acte scanate, semnături,
                ataşamente. ${r.fisiere} fişiere, în foldere cu numele lor.

  documente/    Contractele, anexele şi procesele-verbale, ca pagini web de
                sine stătătoare: ${r.documente} documente.
                Le deschideţi cu dublu-clic şi le tipăriţi (Ctrl+P →
                „Salvează ca PDF"). Textul e cel ÎNGHEŢAT la semnare, nu unul
                refăcut acum.
                Contractele pe care le-aţi semnat cu PDF sunt şi în „fisiere/",
                aşa cum le-aţi descărcat atunci.

  documente/facturi/
                Facturile dumneavoastră, tot ca pagini de tipărit:
                ${r.facturi} facturi. Se deschid şi se tipăresc la fel.
                Cifrele, adresele şi conturile sunt cele ÎNGHEŢATE pe factură în
                ziua emiterii — o factură din iunie nu iese cu adresa de azi.
${lipsuri}
DE CE PRIMIŢI ARHIVA
${'-'.repeat(60)}

Contul nu mai are abonament activ din ${dataRomaneste(r.ciclu)}. Datele se şterg
definitiv pe ${dataRomaneste(expira)}, iar arhiva se şterge odată cu ele.

Legea 82/1991 art. 25 vă obligă să păstraţi documentele financiar-contabile
cinci ani. De aceea vi le dăm ÎNAINTE de ştergere — răspunderea pentru
păstrarea lor trece la dumneavoastră odată cu descărcarea.

Dacă reluaţi abonamentul, nu se şterge nimic şi arhiva asta dispare de la sine.

Aveţi întrebări? contact@primkron.ro
`;
}

// ── Facturile tipăribile ───────────────────────────────────────────────────
//
// 🟥 De ce stă aici încă o dată desenul facturii
//
// Măsurat pe 21 aug 2026: în tot depozitul nu există NICIUN PDF de factură (19
// PDF-uri, toate contracte semnate). PDF-ul facturii se face la cerere, pe
// Vercel, şi nu se păstrează nicăieri. Adică dealerul care pleca primea
// facturile doar ca rânduri de CSV — exact documentul pe care „CITESTE-MA.txt"
// îl invocă drept motiv al arhivei (Legea 82/1991 art. 25, cinci ani).
//
// Arhiva nu poate chema drumul de PDF: acela cere sesiune de OM (RLS), iar
// arhiva se face tocmai pentru o firmă care nu mai are abonament. Şi n-ar fi
// bine nici dacă s-ar putea — o arhivă care se deschide doar cât timp trăiesc
// serverele noastre nu e o arhivă.
//
// Deci: pagină de sine stătătoare, făcută din POZA îngheţată pe factură.
// Aceeaşi hotărâre ca la `api/` şi `src/` — al treilea loc, nu al patrulea
// concept. Paza care le ţine identice citeşte CELĂLALT fişier:
// `__tests__/facturaDinArhivaNuSeDesparteDeHartie.test.ts`.

/** O linie de pe factură, aşa cum stă în `invoice_lines`. */
export interface LinieFactura {
  line_no: number;
  description: string | null;
  unit_code: string | null;
  quantity: number | null;
  unit_price: number | string | null;
  vat_rate: number | string | null;
  line_total: number | string | null;
  vat_amount: number | string | null;
  vin: string | null;
}

/** Factura, exact cu numele coloanelor din bază. */
export interface FacturaDeTiparit {
  id: string;
  invoice_number: string | null;
  invoice_type: string | null;
  issue_date: string | null;
  due_date: string | null;
  currency: string | null;
  regim_marja: boolean | null;
  notes: string | null;
  total_without_vat: number | string | null;
  vat_total: number | string | null;
  total_with_vat: number | string | null;
  anaf_index_incarcare: string | null;
  supplier_name: string | null;
  supplier_reg_com: string | null;
  supplier_cui: string | null;
  supplier_address: string | null;
  supplier_city: string | null;
  supplier_county: string | null;
  supplier_iban: string | null;
  supplier_bank_accounts: unknown;
  supplier_phone: string | null;
  supplier_email: string | null;
  supplier_capital_social: number | string | null;
  supplier_logo_url: string | null;
  customer_name: string | null;
  customer_cui: string | null;
  customer_cnp: string | null;
  customer_address: string | null;
  customer_county: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  linii: LinieFactura[];
}

/**
 * Textele care trăiesc şi în alte fişiere. Nu se rescriu din cap: le ţine
 * lipite proba care citeşte fişierele celelalte.
 */
export const ETICHETA_FARA_NUMAR_IN_ARHIVA = 'Fără număr';
export const MENTIUNE_MARJA_IN_ARHIVA =
  'Regim special conform art. 312 regimul marjei - bunuri second-hand';
export const SUBSOL_LEGAL_IN_ARHIVA =
  'Factura este valabila fara semnatura si stampila, conform art. 319 alin. 29 din C.F.';

/** Cifrele se scriu goale, fără monedă şi fără separator de mii. */
function suma(v: number | string | null | undefined): string {
  return Number(v ?? 0).toFixed(2);
}

/** `2026-08-18` → `18.08.2026`, fără să treacă prin `Date` (fus orar). */
function dataFacturii(zi: string): string {
  const [a, l, z] = zi.slice(0, 10).split('-');
  return `${z}.${l}.${a}`;
}

/** O ciornă n-are număr fiscal; se scrie ce scrie şi pe ecran. */
export function numarulFacturii(numar: string | null): string {
  const n = (numar ?? '').trim();
  if (n === '' || /^(DRAFT|TEST-LIVE)-/.test(n)) return ETICHETA_FARA_NUMAR_IN_ARHIVA;
  return n;
}

export function felulFacturii(tip: string | null): string {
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

/** Conturile ÎNGHEŢATE pe factură, în ordinea în care le-a pus firma. */
export function conturileFacturii(
  lista: unknown,
  ibanVechi: string | null | undefined
): Array<{ eticheta: string; iban: string }> {
  const conturi = Array.isArray(lista)
    ? (lista as Array<{ iban?: string | null; currency?: string | null }>)
    : [];
  const dinLista = conturi
    .filter((c) => typeof c?.iban === 'string' && c.iban.trim() !== '')
    .map((c) => ({
      eticheta: c.currency ? `IBAN (${c.currency}):` : 'IBAN:',
      iban: (c.iban as string).trim(),
    }));
  if (dinLista.length > 0) return dinLista;
  return ibanVechi ? [{ eticheta: 'IBAN:', iban: ibanVechi }] : [];
}

const CSS_FACTURA = `
  @page { size: A4; margin: 12mm 10mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 8pt; color: #1f2430;
         max-width: 190mm; margin: 0 auto; }
  .fa-antet { display: flex; align-items: flex-start; justify-content: space-between; gap: 8mm; }
  .fa-logo { max-height: 16mm; max-width: 60mm; object-fit: contain; }
  .fa-nume-furnizor { font-size: 15pt; font-weight: 700; }
  .fa-banda-wrap { width: 78mm; flex-shrink: 0; }
  .fa-banda { display: flex; align-items: baseline; justify-content: space-between;
              background: #e8622a; color: #fff; padding: 2mm 3mm; }
  .fa-banda span { font-size: 12pt; font-weight: 700; }
  .fa-sub-banda { display: flex; align-items: flex-start; justify-content: space-between;
                  gap: 3mm; padding: 1.5mm 0.5mm 0; }
  .fa-cota { white-space: nowrap; font-weight: 600; }
  .fa-parti { display: flex; gap: 8mm; margin-top: 6mm; }
  .fa-parte { flex: 1; }
  .fa-parte-titlu { font-weight: 600; }
  .fa-parte-nume { margin-top: 1mm; font-size: 11pt; font-weight: 700; }
  .fa-rand { display: flex; gap: 1.5mm; margin-top: 0.4mm; }
  .fa-eticheta { width: 24mm; flex-shrink: 0; font-weight: 600; }
  table.fa-linii { width: 100%; border-collapse: collapse; margin-top: 5mm; }
  table.fa-linii thead th { background: #e8622a; color: #fff; font-weight: 600; font-size: 8pt;
                            padding: 1.6mm 1.5mm; text-align: left; vertical-align: bottom; }
  table.fa-linii thead th.la-dreapta { text-align: right; }
  table.fa-linii thead th span { font-weight: 400; }
  table.fa-linii tbody td { font-size: 8pt; padding: 2mm 1.5mm; vertical-align: top;
                            border-bottom: 0.3pt solid #e6e8ec; }
  table.fa-linii tbody td.la-dreapta { text-align: right; }
  .fa-linie-nume { font-weight: 600; }
  .fa-linie-spec, .fa-linie-vin { margin-top: 0.8mm; font-size: 7pt; color: #5b6472; }
  .fa-mentiune-celula { font-size: 6.8pt; line-height: 1.25; color: #5b6472; text-align: right; }
  .fa-totaluri { display: flex; justify-content: flex-end; margin-top: 3mm; }
  .fa-totaluri-cutie { width: 105mm; }
  .fa-subtotal { display: flex; align-items: center; justify-content: space-between;
                 border-bottom: 0.3pt solid #e6e8ec; padding: 1.5mm 0; }
  .fa-subtotal-baza { flex: 1; text-align: right; padding-right: 14mm; }
  .fa-subtotal-tva { width: 24mm; text-align: right; }
  .fa-total { display: flex; align-items: center; justify-content: space-between; padding: 2.2mm 0;
              font-size: 11pt; font-weight: 700; }
  .fa-subsol { margin-top: 4mm; font-size: 7.5pt; }
  .fa-cartus { display: flex; gap: 4mm; margin-top: 3mm; border: 0.5pt solid #e8622a;
               padding: 2.2mm 3mm; font-size: 7.5pt; }
  .fa-cartus > div { flex: 1; }
  .fa-cartus-titlu { font-weight: 600; }
  .fa-cartus-dreapta { text-align: right; }
  .fa-copie { margin-top: 5mm; font-size: 7pt; color: #5b6472; }
  @media print { .fa-copie { display: none; } }
`;

function rand(eticheta: string, valoare: string | null): string {
  if (valoare === null || valoare.trim() === '') return '';
  return `<div class="fa-rand"><span class="fa-eticheta">${scapaHtml(eticheta)}</span><span>${scapaHtml(valoare)}</span></div>`;
}

/**
 * Factura dealerului, ca pagină de sine stătătoare.
 *
 * Tot ce se tipăreşte vine din POZA îngheţată la emitere — o factură din iunie
 * nu se retipăreşte cu adresa de azi. Sigla se pune doar dacă octeţii ei sunt
 * deja în arhivă; altfel rămâne numele furnizorului, exact ca pe hârtia
 * adevărată, care are aceeaşi cădere.
 */
export function facturaPrintabila(f: FacturaDeTiparit, sigla?: string | null): string {
  const moneda = (f.currency ?? 'RON').toUpperCase();
  const esteMarja = f.regim_marja === true;
  const faraTva = Number(f.vat_total ?? 0) === 0;
  const notita = (f.notes ?? '').trim() || null;
  // Menţiunea ţine locul cifrei doar când NU există TVA de arătat. Un „0.00" ar
  // spune „taxă zero" — fals la marjă (taxa există, e în preţ) şi mut la o firmă
  // neplătitoare, unde art. 310 cere să scrie DE CE.
  const mentiuneInLocDeCifra = esteMarja || (faraTva && notita !== null);
  const mentiune = esteMarja ? (notita ?? MENTIUNE_MARJA_IN_ARHIVA) : notita;

  const linii = f.linii.slice().sort((a, b) => a.line_no - b.line_no);
  const cota = linii.find((l) => Number(l.vat_rate ?? 0) > 0)?.vat_rate ?? null;
  const antetCota = esteMarja
    ? 'TVA Inclus'
    : mentiuneInLocDeCifra
      ? 'Neplatitor'
      : `${cota ?? 0}% - Normala`;

  const numar = numarulFacturii(f.invoice_number);
  const titlu = `${felulFacturii(f.invoice_type)} ${numar}`;
  const adresaFurnizor =
    [f.supplier_address, f.supplier_city, f.supplier_county].filter(Boolean).join(', ') || null;

  const randuriTabel = linii
    .map((l) => {
      const bucati = (l.description ?? '').split('\n').filter((r) => r.trim() !== '');
      const [nume, ...specificatii] = bucati;
      // Seria de şasiu se scrie doar dacă descrierea n-o poartă deja.
      const vin = l.vin && !(l.description ?? '').includes(l.vin) ? l.vin : null;
      const celulaTva = mentiuneInLocDeCifra
        ? `<td class="fa-mentiune-celula">${scapaHtml(mentiune ?? '')}</td>`
        : `<td class="la-dreapta">${suma(l.vat_amount)}</td>`;
      return `      <tr>
        <td>${l.line_no}</td>
        <td>
          <div class="fa-linie-nume">${scapaHtml(nume ?? l.description ?? '')}</div>
          ${specificatii.length > 0 ? `<div class="fa-linie-spec">${specificatii.map((s) => `<div>${scapaHtml(s)}</div>`).join('')}</div>` : ''}
          ${vin ? `<div class="fa-linie-vin">Serie Sasiu: ${scapaHtml(vin)}</div>` : ''}
        </td>
        <td>${scapaHtml(l.unit_code ?? '')}</td>
        <td>${Number(l.quantity ?? 0)}</td>
        <td class="la-dreapta">${suma(l.unit_price)}</td>
        <td class="la-dreapta">${suma(l.line_total)}</td>
        ${celulaTva}
      </tr>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="ro"><head><meta charset="utf-8">
<title>${scapaHtml(titlu)}</title>
<style>${CSS_FACTURA}</style>
</head><body>

<div class="fa-antet">
  <div>${
    sigla
      ? `<img class="fa-logo" src="${sigla}" alt="${scapaHtml(f.supplier_name ?? '')}" />`
      : `<div class="fa-nume-furnizor">${scapaHtml(f.supplier_name ?? '')}</div>`
  }</div>
  <div class="fa-banda-wrap">
    <div class="fa-banda">
      <span>${scapaHtml(felulFacturii(f.invoice_type))}</span>
      <span>${scapaHtml(numar)}</span>
    </div>
    <div class="fa-sub-banda">
      <div>
        ${f.issue_date ? `<div><strong>Data emiterii:</strong> ${dataFacturii(f.issue_date)}</div>` : ''}
        ${f.due_date ? `<div><strong>Termen plata:</strong> ${dataFacturii(f.due_date)}</div>` : ''}
      </div>
      <div class="fa-cota">Cota TVA (${scapaHtml(antetCota)})</div>
    </div>
  </div>
</div>

<div class="fa-parti">
  <div class="fa-parte">
    <div class="fa-parte-titlu">Furnizor:</div>
    <div class="fa-parte-nume">${scapaHtml(f.supplier_name ?? '')}</div>
${rand('Reg. com.:', f.supplier_reg_com)}
${rand('CIF:', f.supplier_cui)}
${rand('Adresa:', adresaFurnizor)}
${conturileFacturii(f.supplier_bank_accounts, f.supplier_iban)
  .map((c) => rand(c.eticheta, c.iban))
  .join('\n')}
${rand('Tel.:', f.supplier_phone)}
${rand('Email:', f.supplier_email)}
${rand('Capital social:', f.supplier_capital_social != null ? String(f.supplier_capital_social) : null)}
  </div>
  <div class="fa-parte">
    <div class="fa-parte-titlu">Client:</div>
    <div class="fa-parte-nume">${scapaHtml(f.customer_name ?? '')}</div>
${rand('CIF/CNP:', f.customer_cui ?? f.customer_cnp)}
${rand('Adresa:', f.customer_address)}
${rand('Judet:', f.customer_county)}
${rand('Tara:', 'Romania')}
${rand('Email:', f.customer_email)}
${rand('Tel.:', f.customer_phone)}
  </div>
</div>

<table class="fa-linii">
  <thead>
    <tr>
      <th style="width: 8mm;">Nr.</th>
      <th>Denumire produs/serviciu</th>
      <th style="width: 11mm;">U.M.</th>
      <th style="width: 11mm;">Cant.</th>
      <th class="la-dreapta" style="width: 26mm;">Preț unitar<br><span>(${scapaHtml(moneda)} fara TVA)</span></th>
      <th class="la-dreapta" style="width: 22mm;">Valoare<br><span>(${scapaHtml(moneda)})</span></th>
      <th class="la-dreapta" style="width: ${mentiuneInLocDeCifra ? '32mm' : '20mm'};">TVA<br><span>(${scapaHtml(moneda)})</span></th>
    </tr>
  </thead>
  <tbody>
${randuriTabel}
  </tbody>
</table>

<div class="fa-totaluri">
  <div class="fa-totaluri-cutie">
    <div class="fa-subtotal">
      <span>Subtotal</span>
      <span class="fa-subtotal-baza">${suma(f.total_without_vat)}</span>
      <span class="fa-subtotal-tva">${suma(f.vat_total)}</span>
    </div>
    <div class="fa-total">
      <span>Total plata</span>
      <span>${suma(f.total_with_vat)} ${scapaHtml(moneda)}</span>
    </div>
  </div>
</div>

<div class="fa-subsol">
  ${f.anaf_index_incarcare ? `<div>Index incarcare ANAF: ${scapaHtml(f.anaf_index_incarcare)}</div>` : ''}
  <div>${SUBSOL_LEGAL_IN_ARHIVA}</div>
</div>

<div class="fa-cartus">
  <div>
    <div class="fa-cartus-titlu">Intocmit de:</div>
    <div>-</div>
    <div>CNP: -</div>
  </div>
  <div>
    <div class="fa-cartus-titlu">Date privind expeditia:</div>
    <div>Numele delegatului: -, CI: -. -. Expediere la data de .........., ora .....</div>
  </div>
  <div class="fa-cartus-dreapta">
    <div class="fa-cartus-titlu">Semnatura de primire:</div>
  </div>
</div>

<div class="fa-copie">Copie de arhivă, tipărită din datele îngheţate pe factură la emitere. Nu se tipăreşte pe hârtie.</div>
</body></html>
`;
}

/** Numele fişierului unei facturi în arhivă. */
export function numeleFacturii(f: FacturaDeTiparit): string {
  const bucati = [numarulFacturii(f.invoice_number), f.customer_name ?? '']
    .map((x) => curataNume(x))
    .filter((x) => x !== '');
  const nume = bucati.length > 0 ? bucati.join(' - ') : `factura-${f.id.slice(0, 8)}`;
  return `${nume}.html`;
}

/**
 * Care dintre fişierele deja luate în arhivă e sigla de pe factură.
 *
 * Adresa îngheţată pe factură e un URL întreg
 * (`…/object/public/dealership_assets/<firmă>/logo.png`), iar cheile din arhivă
 * sunt `depozit/cale`. Se potriveşte pe COADĂ, nu pe egalitate: acelaşi obiect
 * are adrese diferite după cum e cerut (public, semnat, cu parametri).
 *
 * Se caută printre fişierele DEJA descărcate — nicio cerere în plus. Dacă sigla
 * n-a putut fi luată, pagina scrie numele furnizorului, exact ca hârtia
 * adevărată în aceeaşi situaţie.
 */
export function ceFisierEsteSigla(logoUrl: string | null, chei: string[]): string | null {
  const url = (logoUrl ?? '').split('?')[0];
  if (url === '') return null;
  let gasit: string | null = null;
  for (const cheie of chei) {
    if (url.endsWith(`/${cheie}`) && (gasit === null || cheie.length > gasit.length)) gasit = cheie;
  }
  return gasit;
}

/** Ce fel de imagine e, după coada numelui. Doar pentru `data:` din pagină. */
export function felulImaginii(cale: string): string {
  const ext = cale.toLowerCase().split('.').pop() ?? '';
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    default:
      return 'application/octet-stream';
  }
}
