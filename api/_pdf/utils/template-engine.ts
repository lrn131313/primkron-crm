import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
import type { DealerSignatureConfig } from '../data/fetchContractData.js';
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
 * #5 Phase 3 — fills each `dealerSignature` placeholder in the body_html with
 * the dealer's resolved signature (image / typed / drawn), keeping the outer
 * div so its border-top rule + label styling still apply.
 *
 * The placeholder emitted by `dealerSignatureNode.renderHTML` is, modulo
 * attribute order from Tiptap's `mergeAttributes`:
 *
 *   <div data-mode="MODE" data-dealer-signature="MODE" class="…">Semnătură Vânzător</div>
 *
 * We anchor the match on `data-dealer-signature` (order-tolerant), capture the
 * full opening `<div …>` tag, and replace the WHOLE element non-greedily up to
 * its `</div>` (the placeholder contains no nested divs). The resolved
 * signature element is placed ABOVE the original "Semnătură Vânzător" label
 * (split by a `<br/>`), so the printed block reads: signature, thin rule (the
 * div's border-top), then the seller-name label — matching the editor NodeView.
 *
 * Robust: when `sig` is undefined, the mode is unconfigured, or the needed
 * content is null, the placeholder is left UNCHANGED. Never throws.
 */
export function fillDealerSignature(
  bodyHtml: string,
  sig: DealerSignatureConfig | undefined
): string {
  if (!sig) return bodyHtml;

  // Capture: [1] = the full opening `<div … data-dealer-signature … >` tag,
  // [2] = the inner content (the literal "Semnătură Vânzător" label).
  const placeholderRe = /(<div\b[^>]*\bdata-dealer-signature\b[^>]*>)([\s\S]*?)<\/div>/gi;

  return bodyHtml.replace(placeholderRe, (match, openTag: string, inner: string) => {
    const modeMatch = /data-dealer-signature\s*=\s*["']([^"']*)["']/i.exec(openTag);
    const rawMode = (modeMatch?.[1] ?? 'default') as
      | DealerSignatureConfig['defaultMode']
      | 'default';
    const mode: DealerSignatureConfig['defaultMode'] | 'default' =
      rawMode === 'image' || rawMode === 'typed' || rawMode === 'drawn' || rawMode === 'default'
        ? rawMode
        : 'default';

    const signatureInner = resolveSignatureInner(mode, sig);
    // Unconfigured / missing content → leave the placeholder verbatim.
    if (signatureInner === null) return match;

    return `${openTag}${signatureInner}<br/>${inner}</div>`;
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
  dealerSignature?: DealerSignatureConfig
): string {
  const filledBodyHtml = fillDealerSignature(bodyHtml, dealerSignature);
  const styles = loadFile('shared/_styles.css');
  const regularFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Regular.woff2');
  const boldFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Bold.woff2');
  const dancingScriptB64 = loadFontAsBase64('shared/fonts/DancingScript-Regular.woff2');
  const caveatB64 = loadFontAsBase64('shared/fonts/Caveat-Regular.woff2');
  const montserratRegularB64 = loadFontAsBase64('shared/fonts/Montserrat-Regular.woff2');
  const montserratBoldB64 = loadFontAsBase64('shared/fonts/Montserrat-Bold.woff2');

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
    /* Montserrat — the partner-draft brand font, body default (see _styles.css).
       Embedded base64 so headless Chrome renders it under the CSP (font-src
       data:). */
    @font-face {
      font-family: 'Montserrat';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${montserratRegularB64}) format('woff2');
    }
    @font-face {
      font-family: 'Montserrat';
      font-weight: 700;
      font-style: normal;
      src: url(data:font/woff2;base64,${montserratBoldB64}) format('woff2');
    }
    /* #5 Phase 3 — handwriting fonts for typed dealer signatures. Embedded
       base64 so headless Chrome renders them under the CSP (font-src data:);
       only referenced by .dealer-signature-typed. */
    @font-face {
      font-family: 'Dancing Script';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${dancingScriptB64}) format('woff2');
    }
    @font-face {
      font-family: 'Caveat';
      font-weight: 400;
      font-style: normal;
      src: url(data:font/woff2;base64,${caveatB64}) format('woff2');
    }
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
    body p {
      margin: 0.4em 0;
      white-space: pre-wrap;
    }
    /* Empty paragraphs are intentional blank lines (a dealer presses Enter, or a
       template inserts a blank-line spacer). generateHTML serialises them to
       <p></p>, which Chrome collapses to 0 height — give them one line so the
       PDF shows the blank row the editor does (WYSIWYG). */
    body p:empty {
      min-height: 1.4em;
    }
    body ul, body ol {
      margin: 0.4em 0 0.4em 1.4em;
      padding-left: 0.4em;
    }
    body li {
      margin: 0.15em 0;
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
    body table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 10pt; }
    /* Borderless spec table — matches the partner drafts (clean label/value
       columns, bold labels carry the structure instead of a grid). Only the
       car-spec table (oferta + anexa) uses tables in the default set. */
    body td, body th { border: none; padding: 2px 8px; vertical-align: top; }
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
    /* #5 Phase 3 — dealer signature block. In-flow (NO position:absolute),
       seller/LEFT column. Mirrors [data-signature-anchor] (signing space via
       margin-top, a rule via border-top, small label below) but left-aligned
       since this is the seller's own signature, not a two-up signing row. */
    [data-dealer-signature] {
      margin-top: 34pt;
      padding-top: 3pt;
      border-top: 1px solid #333;
      text-align: left;
      font-size: 8.5pt;
      color: #444;
    }
    .dealer-signature-img {
      display: block;
      max-height: 56px;
      max-width: 100%;
      object-fit: contain;
      margin-bottom: 2pt;
    }
    .dealer-signature-typed {
      font-size: 22pt;
      line-height: 1;
      color: #111;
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
