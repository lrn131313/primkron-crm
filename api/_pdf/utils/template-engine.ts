import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Handlebars from 'handlebars';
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
 * Slice 7b — Wraps post-freeze body_html (from Tiptap editor) in the
 * shared HTML scaffold (DOCTYPE + fonts + shared CSS). This is the ONLY
 * render path for contracts — the legacy Handlebars contract templates
 * were removed; contracts with an empty `body_html` get a 422 from the
 * API instead of a template fallback.
 */
export function renderBodyHtmlDocument(bodyHtml: string): string {
  const styles = loadFile('shared/_styles.css');
  const regularFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Regular.woff2');
  const boldFontB64 = loadFontAsBase64('shared/fonts/NotoSans-Bold.woff2');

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
    body td, body th { border: 1px solid #444; padding: 4px 8px; vertical-align: top; }
    body th { background: #f3f4f6; font-weight: 700; text-align: left; }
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
  </style>
</head>
<body>
${bodyHtml}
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
