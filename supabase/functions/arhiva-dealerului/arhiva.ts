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

Făcută de PrimKron. Cuprinde tot ce aţi construit în aplicaţie până azi.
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
                PDF-urile pe care le-aţi generat deja sunt în „fisiere/".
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
