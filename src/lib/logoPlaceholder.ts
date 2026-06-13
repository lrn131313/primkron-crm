/**
 * Deterministic placeholder "logo" for dealerships that haven't uploaded
 * one — an initials monogram on a colored badge (the same idea Gmail/Slack
 * use for avatars). Pure + deterministic so the on-screen editor preview
 * and the server PDF render an identical mark for the same dealership.
 *
 * Mirror: `api/_pdf/utils/logoPlaceholder.ts` (api/* can't import from
 * src/* — Vercel bundles them apart). Keep the two in sync.
 */

// Romanian legal-form suffixes — dropped from initials so "Gold Test SRL"
// reads "GT", not "GS". Normalized (dots stripped, upper-cased) before lookup.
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

/** First letters of the first two meaningful words (legal-form suffix dropped). */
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

// Muted, document-appropriate palette (dark fills carry white initials).
const PLACEHOLDER_PALETTE: readonly string[] = [
  '#1e3a8a', // blue-900
  '#0f766e', // teal-700
  '#7c2d12', // orange-900
  '#581c87', // purple-900
  '#155e75', // cyan-800
  '#9f1239', // rose-800
  '#3f6212', // lime-800
  '#334155', // slate-700
];

/** Stable color pick from the name — same dealership always lands the same hue. */
export function placeholderColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PLACEHOLDER_PALETTE[hash % PLACEHOLDER_PALETTE.length];
}
