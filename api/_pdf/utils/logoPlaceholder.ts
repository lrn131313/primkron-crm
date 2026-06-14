import { escapeHtml } from './footer.js';

/**
 * Server twin of `src/lib/logoPlaceholder.ts` — a deterministic initials
 * monogram for dealerships with no uploaded logo, baked into the PDF
 * header/footer so generated contracts still carry a "sigla" mark. api/*
 * can't import from src/* (separate Vercel bundles); keep the two in sync.
 */

// Mirror of src/lib/logoPlaceholder.ts LEGAL_FORM_TOKENS.
const LEGAL_FORM_TOKENS: ReadonlySet<string> = new Set([
  'SRL',
  'SRLD',
  'SA',
  'SCA',
  'SNC',
  'SCS',
  'PFA',
  'II',
  'IF',
]);

function normalizeToken(token: string): string {
  return token.replace(/\./g, '').toUpperCase();
}

export function dealershipInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !LEGAL_FORM_TOKENS.has(normalizeToken(w)));
  if (words.length === 0) {
    return (name.trim().slice(0, 2) || '?').toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

// Mirror of src/lib/logoPlaceholder.ts PLACEHOLDER_PALETTE.
const PLACEHOLDER_PALETTE: readonly string[] = [
  '#1e3a8a',
  '#0f766e',
  '#7c2d12',
  '#581c87',
  '#155e75',
  '#9f1239',
  '#3f6212',
  '#334155',
];

export function placeholderColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PLACEHOLDER_PALETTE[hash % PLACEHOLDER_PALETTE.length];
}

/** Self-contained SVG badge markup (intrinsic 64×64). */
export function buildPlaceholderLogoSvg(name: string): string {
  const initials = escapeHtml(dealershipInitials(name));
  const color = placeholderColor(name);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${color}"/><text x="32" y="32" dy="0.35em" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" fill="#ffffff">${initials}</text></svg>`;
}

/**
 * Placeholder rendered as a data-URI <img> sized to `px`. Chromium reliably
 * rasterizes data-URI images in the print header/footer context, where an
 * inline <svg> is flaky — so we inline the SVG as a base64 data URI (the
 * renderer's request allowlist permits `data:`).
 */
export function buildPlaceholderLogoImg(name: string, px: number): string {
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(
    buildPlaceholderLogoSvg(name),
    'utf8'
  ).toString('base64')}`;
  return `<img src="${dataUri}" style="height:${px}px;width:${px}px;display:inline-block;vertical-align:middle;" alt="" />`;
}
