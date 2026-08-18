import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
import type { DealerSignatureConfig } from '../data/fetchContractData.js';
import { reteta } from './geometriaPaginii.js';
import { registerHelpers } from './handlebars-helpers.js';

// Register helpers once at module load (persists across warm invocations)
registerHelpers();

// Cache compiled templates in module scope
const templateCache = new Map<string, HandlebarsTemplateDelegate>();

// ESM-safe equivalent of CJS __dirname. Vercel bundles api/* as ESM.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getTemplateDir(): string {
  // __dirname is api/_pdf/utils/, templates are at api/_pdf/templates/
  return path.join(__dirname, '..', 'templates');
}

function loadAndCompile(templatePath: string): HandlebarsTemplateDelegate {
  if (templateCache.has(templatePath)) {
    return templateCache.get(templatePath)!;
  }

  const fullPath = path.join(getTemplateDir(), templatePath);
  const source = fs.readFileSync(fullPath, 'utf-8');
  const compiled = Handlebars.compile(source);
  templateCache.set(templatePath, compiled);
  return compiled;
}

function loadFile(filePath: string): string {
  return fs.readFileSync(path.join(getTemplateDir(), filePath), 'utf-8');
}

function loadFontAsBase64(fontPath: string): string {
  const buffer = fs.readFileSync(path.join(getTemplateDir(), fontPath));
  return buffer.toString('base64');
}

/**
 * Familia cu care e cules formularul național ITL 054 — singurul draft al
 * partenerului scris cu literă „cu piciorușe".
 *
 * Măsurat în `word/styles.xml`: rețeta implicită a acelui draft cere **Times
 * New Roman**, iar în tot documentul există o singură cerere de alt font.
 * Celelalte patru drafturi cer Montserrat (216, 709, 146 și 226 de cereri).
 *
 * Times New Roman e al Microsoft și nu se poate împacheta într-un PDF pe care
 * îl dăm mai departe. Liberation Serif e clona lui cu ACELEAȘI lățimi de
 * literă — „metric-compatible" înseamnă că fiecare literă ocupă exact cât
 * ocupa în original, deci rândurile se rup în aceleași locuri și formularul
 * ocupă tot atâta hârtie. Numele stă aici, într-un singur loc, fiindcă e ȘI
 * numele scris în șablon (`src/templates/defaults/cvcNational.ts`) ȘI cheia
 * după care decidem mai jos dacă îl mai împachetăm.
 */
export const FAMILIA_SERIF = 'Liberation Serif';

export interface FataDeLitera {
  familie: string;
  greutate: 400 | 700;
  stil: 'normal' | 'italic';
  fisier: string;
}

/** Montserrat — corpul a șase din cele șapte documente. Mereu împachetat. */
export const MONTSERRAT: readonly FataDeLitera[] = [
  { familie: 'Montserrat', greutate: 400, stil: 'normal', fisier: 'Montserrat-Regular.woff2' },
  { familie: 'Montserrat', greutate: 700, stil: 'normal', fisier: 'Montserrat-Bold.woff2' },
  { familie: 'Montserrat', greutate: 400, stil: 'italic', fisier: 'Montserrat-Italic.woff2' },
  { familie: 'Montserrat', greutate: 700, stil: 'italic', fisier: 'Montserrat-BoldItalic.woff2' },
];

/** Liberation Serif — doar formularul național. */
export const SERIF: readonly FataDeLitera[] = [
  {
    familie: FAMILIA_SERIF,
    greutate: 400,
    stil: 'normal',
    fisier: 'LiberationSerif-Regular.woff2',
  },
  { familie: FAMILIA_SERIF, greutate: 700, stil: 'normal', fisier: 'LiberationSerif-Bold.woff2' },
  { familie: FAMILIA_SERIF, greutate: 400, stil: 'italic', fisier: 'LiberationSerif-Italic.woff2' },
  {
    familie: FAMILIA_SERIF,
    greutate: 700,
    stil: 'italic',
    fisier: 'LiberationSerif-BoldItalic.woff2',
  },
];

/** Scrisurile de mână — doar când dealerul chiar și-a ales o semnătură tipărită. */
export const SEMNATURI: readonly FataDeLitera[] = [
  {
    familie: 'Dancing Script',
    greutate: 400,
    stil: 'normal',
    fisier: 'DancingScript-Regular.woff2',
  },
  { familie: 'Caveat', greutate: 400, stil: 'normal', fisier: 'Caveat-Regular.woff2' },
];

function declara(fata: FataDeLitera): string {
  const b64 = loadFontAsBase64(`shared/fonts/${fata.fisier}`);
  return `    @font-face {
      font-family: '${fata.familie}';
      font-weight: ${fata.greutate};
      font-style: ${fata.stil};
      src: url(data:font/woff2;base64,${b64}) format('woff2');
    }`;
}

/**
 * Împachetează în pagină DOAR fonturile pe care documentul chiar le cere.
 *
 * Fiecare literă a fiecărui font călătorește în interiorul paginii, scrisă în
 * clar (base64) — regula de siguranță a paginii (`font-src data:`) nu lasă
 * Chromium să aducă nimic de pe internet. Cele douăsprezece fonturi cântăresc
 * împreună 473 KB, care devin ~630 KB scrise așa; le-am trimite pe toate la
 * fiecare document tipărit, degeaba.
 *
 * Cum știm ce cere documentul: DOUĂ drumuri, fiindcă litera poate veni din
 * două locuri.
 *
 *   * **rețeta documentului** (`reteta(documentType)`) — formularul ITL 054 e
 *     cules cu literă cu piciorușe pe TOATĂ foaia, deci familia lui e scrisă
 *     o dată, pentru tot documentul, nu pe fiecare rând;
 *   * **scris pe rând** — semnătura dactilografiată a dealerului, pusă în
 *     pagină de `fillDealerSignature` cu câteva rânduri mai sus. De aceea
 *     funcția primește HTML-ul DEJA completat, nu cel brut.
 *
 * ⚠️ Al doilea drum NU e de ajuns singur, și a fost cât pe ce să rămână așa:
 * din clipa în care familia s-a mutat în rețeta documentului, numele ei nu mai
 * apare nicăieri în `body_html`. O căutare în HTML ar fi întors „nu trebuie" —
 * iar formularul ar fi ieșit cu Montserrat, tăcut.
 *
 * Montserrat rămâne mereu: e corpul a șase din cele șapte documente și
 * rezerva celui de-al șaptelea.
 */
export function blocFonturi(htmlCompletat: string, documentType?: string): string {
  const familiaDocumentului = reteta(documentType ?? '').familie;
  const cereSerif =
    familiaDocumentului.includes(FAMILIA_SERIF) || htmlCompletat.includes(FAMILIA_SERIF);
  const cerute = [
    ...MONTSERRAT,
    ...SERIF.filter(() => cereSerif),
    ...SEMNATURI.filter((fata) => htmlCompletat.includes(fata.familie)),
  ];
  return cerute.map(declara).join('\n');
}

/** Minimal HTML-entity escaping for text injected into the PDF markup. */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Typed-signature font slug → CSS family. Mirrors DealerSignatureView. */
const SIGNATURE_FONT_FAMILY: Record<string, string> = {
  'dancing-script': "'Dancing Script', cursive",
  caveat: "'Caveat', cursive",
};

/**
 * Builds the inner signature element for a resolved mode, or null when the
 * mode is unconfigured / its content is missing (caller then leaves the
 * placeholder text untouched).
 */
function resolveSignatureInner(
  mode: DealerSignatureConfig['defaultMode'] | 'default',
  sig: DealerSignatureConfig
): string | null {
  // `default` resolves to the dealer's configured default mode.
  const effectiveMode = mode === 'default' ? sig.defaultMode : mode;
  if (!effectiveMode) return null;

  if (effectiveMode === 'image' || effectiveMode === 'drawn') {
    const src = effectiveMode === 'image' ? sig.imageBase64 : sig.drawnBase64;
    // Trust-boundary guard (review-all): only embed an actual image data URI.
    // urlToBase64 returns `data:<content-type>;base64,…` (and already caps at
    // 5MB); rejecting a non-image content-type — e.g. a file uploaded outside
    // the validating Settings UI — yields the empty signature block instead of
    // a broken embed. (The PDF CSP has no script-src, so no execution risk.)
    if (!src || !src.startsWith('data:image/')) return null;
    return `<img src="${src}" class="dealer-signature-img" alt="Semnătură vânzător" />`;
  }

  // typed
  if (!sig.typedText) return null;
  const family =
    SIGNATURE_FONT_FAMILY[sig.typedFont ?? 'dancing-script'] ?? "'Dancing Script', cursive";
  return `<span class="dealer-signature-typed" style="font-family: ${family};">${escapeHtml(sig.typedText)}</span>`;
}

/**
 * Renders each free-floating `dealerSignature` carrier in the body_html as a
 * CONTENT-ANCHORED, transform-positioned signature — replacing the old pdf-lib
 * stamp. This is what keeps editor↔preview↔PDF parity: the carrier is appended
 * at the document end, so in body_html it sits at the content end (just below
 * the signatory block) exactly as it does in the editor + preview. A zero-height
 * `position:relative` wrapper at that flow point + a `transform:translate(...)`
 * child lands the signature at the SAME content-relative spot the editor shows,
 * regardless of how the three engines paginate (no page-geometry % involved).
 *
 * The carrier emitted by `dealerSignatureNode.renderHTML` is, modulo attribute
 * order from Tiptap's `mergeAttributes`:
 *
 *   <div data-dealer-signature="MODE" data-id=… data-x=… data-y=… data-w=…
 *        data-h=… data-rot=… data-confirmed=… style="display:none"></div>
 *
 * Coordinates (see signatureGeometry.ts): xPct = LEFT edge % of page width from
 * the page left; yPct = TOP edge % of page height as an offset BELOW the carrier
 * (content end); widthPct/heightPct = size % of page; rotationDeg = CSS CW about
 * center. translateX subtracts the 15mm page margin (the carrier sits at the
 * content left, the page left is 15mm further left).
 *
 * Only CONFIRMED placements render (drafts stay display:none — hidden — like the
 * old confirmed-only stamp). Robust: when `sig` is undefined, the carrier is
 * unconfirmed, the mode is unconfigured, or the image is missing, the carrier is
 * left verbatim (display:none → invisible). Never throws.
 */
export function fillDealerSignature(
  bodyHtml: string,
  sig: DealerSignatureConfig | undefined
): string {
  if (!sig) return bodyHtml;

  const placeholderRe = /(<div\b[^>]*\bdata-dealer-signature\b[^>]*>)([\s\S]*?)<\/div>/gi;

  return bodyHtml.replace(placeholderRe, (match, openTag: string) => {
    // Drafts never reach the printed/legal artifact — leave them display:none.
    if (!/\bdata-confirmed\s*=\s*["']true["']/i.test(openTag)) return match;

    const modeMatch = /data-dealer-signature\s*=\s*["']([^"']*)["']/i.exec(openTag);
    const rawMode = (modeMatch?.[1] ?? 'default') as
      | DealerSignatureConfig['defaultMode']
      | 'default';
    const mode: DealerSignatureConfig['defaultMode'] | 'default' =
      rawMode === 'image' || rawMode === 'typed' || rawMode === 'drawn' || rawMode === 'default'
        ? rawMode
        : 'default';

    const signatureInner = resolveSignatureInner(mode, sig);
    if (signatureInner === null) return match;

    const num = (key: string, fallback: number): number => {
      const m = new RegExp(`${key}\\s*=\\s*["']([^"']*)["']`, 'i').exec(openTag);
      const v = m ? Number.parseFloat(m[1]) : Number.NaN;
      return Number.isFinite(v) ? v : fallback;
    };
    const xPct = num('data-x', 4);
    const yPct = num('data-y', 2);
    const widthPct = num('data-w', 28);
    const heightPct = num('data-h', 7);
    const rotationDeg = num('data-rot', 0);

    const w = ((widthPct / 100) * 210).toFixed(2);
    const h = ((heightPct / 100) * 297).toFixed(2);
    const tx = ((xPct / 100) * 210 - 15).toFixed(2);
    const ty = ((yPct / 100) * 297).toFixed(2);

    return (
      `<div class="dealer-signature-float" style="position:relative;height:0;margin:0;padding:0;border:0;">` +
      `<div style="position:absolute;left:0;top:0;width:${w}mm;height:${h}mm;` +
      `transform:translate(${tx}mm,${ty}mm) rotate(${rotationDeg}deg);transform-origin:center;` +
      `display:flex;align-items:center;justify-content:center;overflow:visible;">` +
      `${signatureInner}</div></div>`
    );
  });
}

/**
 * Slice 7b — Wraps post-freeze body_html (from Tiptap editor) in the
 * shared HTML scaffold (DOCTYPE + fonts + shared CSS). This is the ONLY
 * render path for contracts — the legacy Handlebars contract templates
 * were removed; contracts with an empty `body_html` get a 422 from the
 * API instead of a template fallback.
 *
 * #5 Phase 3 — `dealerSignature` (optional) resolves the dealer's configured
 * signature into the body's `dealerSignature` placeholders; omitting it leaves
 * the placeholders untouched (graceful no-op for callers without the data).
 */
export function renderBodyHtmlDocument(
  bodyHtml: string,
  dealerSignature?: DealerSignatureConfig,
  documentType?: string
): string {
  const filledBodyHtml = fillDealerSignature(bodyHtml, dealerSignature);
  const styles = loadFile('shared/_styles.css');
  const r = reteta(documentType ?? '');

  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;">
  <style>
${blocFonturi(filledBodyHtml, documentType)}
    ${styles}
    /* Slice 7b: chip rendering for PDF — strip any accidental amber/ring
       Tailwind utility leakage. The Tiptap renderHTML attaches a
       Tailwind class string but the PDF render doesn't process Tailwind,
       so this is defensive. */
    [data-contract-variable] {
      background: transparent !important;
      color: inherit !important;
      padding: 0 !important;
      border: 0 !important;
      box-shadow: none !important;
      font-size: inherit !important;
      font-weight: inherit !important;
      display: inline !important;
      /* customer.party_identity prints one labelled line per field (the
         partner's buyer block); every other chip is single-line, for which
         pre-line behaves exactly like normal. */
      white-space: pre-line !important;
    }
    /* A chip authored bold (e.g. the offer price values) — higher specificity +
       !important beats the font-weight reset above so the value renders bold. */
    [data-contract-variable][data-bold="true"] {
      font-weight: 700 !important;
    }
    /* Slice 7b.3: scaffold typography for Tiptap-authored content. The
       legacy Handlebars templates style h1 as center-aligned by
       convention; for editor content the dealer controls alignment, so
       reset text-align and tighten the heading rhythm. Lists, paragraphs
       and blockquotes get print-friendly defaults that mirror the
       on-screen editor layout. */
    body > h1, body > h2, body > h3,
    body > div > h1, body > div > h2, body > div > h3 {
      text-align: inherit;
    }
    /* Compact heading sizes matching the partner drafts — most titles are
       10pt (= body) and the national form's is 14pt; _styles.css defaults
       h1 to 14pt, so tighten the Tiptap body to a modest title scale. */
    body > h1, body > div > h1 { font-size: 12pt; }
    body > h2, body > div > h2 { font-size: 11pt; }
    body > h3, body > div > h3 { font-size: 10.5pt; }
    /* ProseMirror renders paragraphs with white-space: pre-wrap in the
       editor; the PDF must match (WYSIWYG) — default-template signature
       columns („Furnizor: … Cumpărător:") and dotted fill-in lines rely
       on literal run-of-space alignment that HTML would otherwise
       collapse. */
    /* ⚠️ REȚETA DE BAZĂ A PAGINII — trebuie să fie identică în toate cele trei
       locuri unde se vede un document: aici (hârtia), .document-preview-body
       din src/index.css (previzualizarea) și clasele editorului din
       src/components/contracts/DocumentEditor.tsx. Le ține în acord testul
       src/components/contracts/__tests__/retetaPaginii.test.ts, care citește
       toate trei fișierele ca text — api/ n-are voie să importe din src/.

       ⚠️ Fără accente grave în comentariile de aici: tot blocul de stil e un
       șir-șablon JavaScript, iar un accent grav îl închide în mijloc. Măsurat:
       exact greșeala asta a spart fișierul o dată, cu „Expected ; but found
       src" — și tsc n-o prinde până nu recompilezi fișierul.

       Valorile vin din docDefaults al drafturilor partenerului: Montserrat,
       10pt, interlinie 1,15, 10pt DUPĂ fiecare paragraf și nimic înainte.
       Măsurat pe toate cele cinci drafturi cu Montserrat.

       Interlinia se scrie AICI, nu în _styles.css, fiindcă foaia aia e
       împărțită cu drumul vechi (pagina de partajare mașină), care are ritmul
       lui și n-are de-a face cu drafturile. */
    body {
      font-family: ${r.familie};
      font-size: ${r.pt}pt;
      line-height: ${r.interlinie};
    }
    body p {
      margin: 0 0 ${r.dupaParagrafPt}pt;
      white-space: pre-wrap;
      /* Un șir lung de puncte („.........") e, pentru browser, UN singur cuvânt
         uriaș — nu-l rupe niciodată de la sine și îl lasă să iasă din pagină.
         Regula exista doar pe celulele de tabel (pentru serii de șasiu), nu și
         pe paragrafe.
         MĂSURAT ÎNAINTE: rândul de observații al procesului-verbal are azi 203
         puncte = 752px într-o coloană de 515px, adică 32% cad în afara
         marginii. Cu cele 880 de puncte ale draftului ar fi 84%. */
      overflow-wrap: break-word;
      /* Draftul aliniază câteva rânduri cu tabulatori. Fără o valoare fixă,
         browserul folosește 8 caractere, iar Word alta — aceleași rânduri ar
         ieși aliniate diferit pe ecran și pe hârtie. 1,27 cm e pasul implicit
         al paginii Word din care vin drafturile. */
      tab-size: 1.27cm;
    }
    /* Empty paragraphs are intentional blank lines (a dealer presses Enter, or a
       template inserts a blank-line spacer). generateHTML serialises them to
       <p></p>, which Chrome collapses to 0 height — give them one line so the
       PDF shows the blank row the editor does (WYSIWYG). */
    body p:empty {
      min-height: ${r.interlinie}em;
    }
    /* Retragerea listelor: 1,27 cm până la text. Măsurat în numbering.xml —
       TOATE listele din TOATE cele patru drafturi au aceeași geometrie
       (stânga 1,27 cm, semnul agățat cu 0,635 cm), deci e o valoare unică.
       Înainte: 1,4em margine + 0,4em umplutură ≈ 0,63 cm, adică exact
       jumătate — listele păreau lipite de text. */
    body ul, body ol {
      margin: 0 0 ${r.dupaParagrafPt}pt;
      padding-left: 1.27cm;
    }
    /* Liste cu litere: draftul scrie „a)", cu PARANTEZĂ; implicitul e „a.".
       Ținut strict pe type="a" — azi doar lista scopurilor din acordul GDPR —
       ca să nu atingă nicio altă listă. Perechea din aplicație e în
       src/index.css; dacă una se schimbă fără cealaltă, ecranul și hârtia
       încep să difere. */
    body ol[type="a"] {
      list-style-type: lower-alpha;
    }
    body ol[type="a"] > li::marker {
      content: counter(list-item, lower-alpha) ") ";
    }
    /* Notele formularului ITL 054: cifră cu PARANTEZĂ și prima linie ieșită în
       afară. Măsurat în draft, pe paragrafele listei (care își rescriu tiparul):
       text la 0,25 cm, agățare 0,385 cm — deci în Word numărul iese cu 0,135 cm
       ÎN AFARA cutiei. Cutia plutitoare n-o putem reproduce, așa că păstrăm
       DISTANȚA de agățare (0,385 cm) și lipim numărul de marginea paginii, în
       loc să-l scoatem afară.
       Retragerea o dă DOAR umplutura listei: semnul stă în afara ei (purtarea
       obișnuită a browserului), deci se desenează chiar în stânga textului, iar
       rândurile următoare se aliniază la 0,385 cm. La 6pt, „1)" încape în
       0,385 cm și se oprește exact la marginea paginii.
       ⚠️ Prima încercare a pus „list-style-position: inside" cu text-indent
       negativ, ca în Word. MĂSURAT pe hârtie: nu merge — rândul de listă are
       înăuntru un paragraf, adică un bloc, iar semnul primește atunci un rând
       numai al lui. Cele șase note ieșeau pe douăsprezece rânduri.
       Ținut strict pe type="1", ca să nu atingă nicio altă listă.
       Perechea e in src/index.css. */
    body ol[type="1"] {
      padding-left: 0.385cm;
    }
    body ol[type="1"] > li::marker {
      content: counter(list-item) ") ";
    }
    /* Golul dintre două buline vine din rețeta documentului, nu din foaie.
       Înainte scria 0.15em — o cifră inventată (≈1,5 pt), pe care ecranul n-o
       avea. Măsurat în drafturi: 0 pt la patru din cinci (stilul
       „ListParagraph" are w:contextualSpacing, adică „nu adăuga spațiu între
       paragrafe de același stil"), 3,6 pt la acordul GDPR.
       Se pune pe „li + li", nu pe „li", ca să nu atârne spațiu și după ultima
       bulină și ca să nu depindă de prăbușirea marginilor.
       ⚠️ Fără accente grave în comentariul ăsta: e într-un șir-șablon
       JavaScript, iar un accent grav îl închide în mijloc. */
    body li {
      margin: 0;
    }
    body li + li {
      margin-top: ${r.intreBulinePt}pt;
    }
    body li > p {
      margin: 0;
    }
    body blockquote {
      border-left: 2pt solid #888;
      padding-left: 8pt;
      margin: 0.6em 0;
      color: #555;
    }
    body strong { font-weight: 700; }
    body em { font-style: italic; }
    body s { text-decoration: line-through; }
    /* Task 11 — tables authored in Tiptap (@tiptap/extension-table is
       now enabled in the editor; legal templates use e.g. a 4-column
       car spec table). Tiptap wraps the table in a div and emits a
       colgroup — plain table/td/th selectors cover that structure. */
    /* WYSIWYG with the editor (user 2026-07-02): every authored table keeps
       table-layout: fixed (equal columns regardless of content — auto-layout
       collapsed short cells and squeezed long ones differently than the
       editor). Long unbroken values (VIN, model names) wrap onto a new line
       inside their cell via overflow-wrap on td/th below. */
    body table { width: 100%; table-layout: fixed; border-collapse: collapse; margin: 8px 0; font-size: 10pt; }
    /* Bordered cells matching the EDITOR's table grid (gray-300) — the user
       wants the car-spec table to read as a table in print too (2026-07-02;
       supersedes the earlier borderless-per-partner-draft decision).
       overflow-wrap lets long unbroken values (VIN) break inside the fixed
       column instead of overflowing it. */
    body td, body th { border: 1px solid #d1d5db; padding: 2px 8px; vertical-align: top; overflow-wrap: break-word; }
    /* EXCEPTION: the signatory block (VÂNZĂTOR / CUMPĂRĂTOR) is a layout-only
       table — aligned columns, NO visible grid (user 2026-06-30). */
    body table.signatory-cols td, body table.signatory-cols th { border: none; }
    /* Cartușele oficiale ale formularului ITL 054 — casetele cu chenar în care
       organul fiscal scrie. In draft sunt cutii care PLUTESC peste pagina, cu
       chenar de 0,75 pt; la noi sunt un tabel cu trei coloane, fiindcă tabelul
       curge cu textul si se vede la fel pe toate cele trei suprafete.
       Latimile vin din masuratoare: caseta A 57,1 mm, golul dintre ele 78 mm,
       caseta B 53,1 mm, dintr-o coloana de 185 mm.
       Coloana din mijloc e doar aer: fara chenar. */
    body table.cartuse { table-layout: fixed; margin: 0 0 4pt; }
    body table.cartuse td {
      border: 0.75pt solid #000;
      padding: 1mm 1.5mm;
      vertical-align: top;
      width: 30%;
    }
    /* Coloana din mijloc e golul dintre casete, si acolo sta TITLUL: fara
       chenar, asezat la mijlocul inaltimii, ca in draft.
       Masurat: golul e 69,8 → 150,8 mm = 81,0 mm, iar cel mai lat rand al
       titlului („A UNUI MIJLOC DE TRANSPORT") are 77,8 mm. De aceea coloana
       nu poate scadea sub ~43 %: la 41 % (75,9 mm) titlul se rupea in doua. */
    body table.cartuse td:nth-child(2) {
      border: none;
      width: 43%;
      padding: 0;
      vertical-align: middle;
    }
    body table.cartuse td:nth-child(3) { width: 27%; }
    /* Antetul formularului: doua casete mici, lipite una de alta spre mijloc.
       Masurat: „Model 2016 ITL 054" 62,8 → 99,3 mm si „Anexa nr. 2"
       104,6 → 130,5 mm, dintr-o coloana de 185 mm. Deci nu la marginile foii,
       cum ieseau cu tabelul de trei coloane, ci in treimea din mijloc. */
    body table.cartuse-antet { table-layout: fixed; margin: 0 0 1pt; }
    body table.cartuse-antet td { border: none; padding: 0; }
    body table.cartuse-antet td:nth-child(1) { width: 34%; }
    body table.cartuse-antet td:nth-child(2) { width: 20%; border: 0.75pt solid #000; padding: 1mm 1.5mm; }
    body table.cartuse-antet td:nth-child(3) { width: 3%; }
    /* „Anexa nr. 2" NU are chenar: in draft linia casetei e ALBA
       (a:ln srgbClr FFFFFF), adica invizibila pe hartie alba. Padding-ul
       ramane, ca sa nu-i sara textul cu un milimetru la stanga. */
    body table.cartuse-antet td:nth-child(4) { width: 14%; padding: 1mm 1.5mm; }
    body table.cartuse-antet td:nth-child(5) { width: 29%; }
    /* Piciorul formularului: doua randuri de cate doua casete, plus una lata
       cat foaia. Masurat pe draftul tiparit, numarand coloanele de pixeli
       negri: 13,1 → 128,0 mm caseta din stanga, 5,3 mm gol, 133,3 → 204,2 mm
       caseta din dreapta. Din 190,8 mm de rand: 60 % / 3 % / 37 %.
       Randurile stau lipite — intre ele sunt 0,4 mm, cat o linie. */
    body table.cartuse-jos { table-layout: fixed; margin: 0 0 0.5mm; }
    body table.cartuse-jos td {
      border: 0.75pt solid #000;
      padding: 1mm 1.5mm;
      vertical-align: top;
      width: 60%;
    }
    body table.cartuse-jos td:nth-child(2) { border: none; width: 3%; padding: 0; }
    body table.cartuse-jos td:nth-child(3) { width: 37%; }
    /* Caseta lata cat foaia (13,5 → 203,6 mm): rama corpului de formular si
       nota 7) de la picior. In draft nu sunt casete plutitoare, ci paragrafe
       cu chenar (w:pBdr) — de aceea linia lor e mai SUBTIRE decat a casetelor:
       sz=4, adica 4 optimi de punct = 0,5 pt (casetele plutitoare au 0,75).
       Spatiile masurate: 1 pt sus si jos, 4 pt la stanga, 10 pt la dreapta. */
    body table.cartus-lat { table-layout: fixed; margin: 0 0 0.5mm; }
    body table.cartus-lat td {
      border: 0.5pt solid #000;
      padding: 1pt 10pt 1pt 4pt;
      vertical-align: top;
    }
    body th { font-weight: 700; text-align: left; }
    body td > p, body th > p { margin: 0; }
    /* Signature anchors — base: a signing space (margin-top) above a line
       (border-top), label below. Mirrors the editor (signatureAnchorNode.ts
       + index.css). A LONE anchor (GDPR's separate client/operator
       sections) stays full width. */
    [data-signature-anchor] {
      margin-top: 34pt;
      padding-top: 3pt;
      border-top: 1px solid #333;
      text-align: center;
      font-size: 8.5pt;
      color: #444;
    }
    /* Two CONSECUTIVE anchors (dealer + customer in the contract templates)
       sit side by side — seller LEFT, buyer RIGHT. Tiptap serialises the
       block nodes with no whitespace between them, so 48%+48% fits a row. */
    [data-signature-anchor]:has(+ [data-signature-anchor]),
    [data-signature-anchor] + [data-signature-anchor] {
      display: inline-block;
      width: 48%;
      box-sizing: border-box;
      vertical-align: top;
    }
    /* Free-floating dealer signature (content-anchored, see fillDealerSignature).
       The wrapper is a zero-height anchor at the document content end; its inner
       div is the transform-positioned signature box. The image/typed content
       fills that box so the PDF matches the editor overlay + preview. */
    .dealer-signature-float .dealer-signature-img {
      display: block;
      width: 100%;
      height: 100%;
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      margin: 0;
    }
    .dealer-signature-float .dealer-signature-typed {
      font-size: 22pt;
      line-height: 1;
      color: #111;
      white-space: nowrap;
    }
  </style>
</head>
<body>
${filledBodyHtml}
</body>
</html>`;
}

/**
 * Renders a complete HTML page ready for Chromium PDF rendering.
 * Injects base layout, styles, fonts, and template-specific content.
 */
export function renderTemplate(
  entityType: string,
  documentType: string,
  data: Record<string, unknown>
): string {
  // Load shared resources
  const styles = loadFile('shared/_styles.css');
  const regularFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Regular.woff2');
  const boldFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Bold.woff2');

  // Resolve template path. Contracts no longer have Handlebars templates
  // — every contract renders via `renderBodyHtmlDocument` (Tiptap
  // body_html); callers return 422 on empty body instead of falling
  // through here.
  const templateMap: Record<string, string> = {
    'car_share:car_share': 'car/car-share.html',
    'invoice:factura': 'invoice/factura.html',
  };

  const templatePath = templateMap[`${entityType}:${documentType}`];
  if (!templatePath) {
    throw new Error(`Template not found: ${entityType}:${documentType}`);
  }

  // Compile and render the specific template
  const template = loadAndCompile(templatePath);
  const bodyHtml = template({ ...data, documentType });

  // Assemble full HTML page
  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:;">
  <style>
    @font-face {
      font-family: 'Noto Sans';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${regularFontB64}) format('woff2');
    }
    @font-face {
      font-family: 'Noto Sans';
      font-weight: 700;
      font-style: normal;
      src: url(data:font/woff2;base64,${boldFontB64}) format('woff2');
    }
    ${styles}
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
