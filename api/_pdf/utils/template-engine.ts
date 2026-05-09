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
 * shared HTML scaffold (DOCTYPE + fonts + shared CSS). Use this branch
 * when the contract has been generated at least once and `body_html`
 * is non-empty on the contracts row. Legacy contracts without body_html
 * fall through to the Handlebars `renderTemplate` below.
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
    body p {
      margin: 0.4em 0;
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
    /* Tables authored in Tiptap (StarterKit ships table extension via
       opt-in; safe to style now so future enabling Just Works). */
    body table { width: 100%; border-collapse: collapse; margin: 6pt 0; }
    body th, body td { padding: 4pt 6pt; border: 0.5pt solid #d1d5db; vertical-align: top; }
    body th { background: #f3f4f6; font-weight: 700; text-align: left; }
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

  // Resolve template path
  const templateMap: Record<string, string> = {
    'contract:cvcs': 'contract/cvcs.html',
    'contract:cvc_cadru': 'contract/cvcs.html',
    'contract:oferta': 'contract/oferta.html',
    'contract:pvr': 'contract/pvr.html',
    'sale:proces_verbal': 'sale/proces-verbal.html',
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
