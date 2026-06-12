import type { PdfRenderChrome } from '../renderer.js';

/**
 * Per-dealership PDF footer + chrome policy.
 *
 * The partner's legal docx templates carry a per-page footer with a 3-line
 * company identity block (centered) and a logo-only header (top-left). The
 * body transcriptions intentionally omit that page chrome — it is injected
 * here at render time from the dealership's own data, so every tenant gets
 * 1:1 layout parity with its own identity.
 *
 * Partner reference layout (HardTech Motors, footer1.xml — identical in all
 * 5 chromed docs):
 *
 *   HardTech Motors SRL • Brasov, Str. Buzesti 11 • J2024000398080 • CUI 49548767
 *   Cont BT: RO61 BTRL RONC RT0C Q716 1901 • Cont Raiffeisen: RO86 ...
 *   office@hardtechmotors.com • hardtech.ro • 0723114114
 *
 * Multi-tenant mapping (our schema holds ONE bank account, not two):
 *   line 1 — {company_name} • {city}, {address} • {reg_commerce} • CUI {cui}
 *   line 2 — Cont {bank_name}: {iban}   (omitted entirely when no IBAN;
 *            bank_name falls back to the word 'bancar')
 *   line 3 — {email} • {website} • {phone}
 *
 * Missing segments are skipped along with their bullet separator (no
 * dangling •). All values are HTML-escaped — the renderer injects the
 * returned lines verbatim into the Puppeteer footerTemplate.
 */

/**
 * Official înstrăinare-dobândire form (cvc_national) has NO header/footer
 * in the source docx — it must render bare. Both generate-pdf and
 * submit-to-docuseal route through `buildContractChrome`, which returns
 * `undefined` for these types.
 */
export const CHROMELESS_DOCUMENT_TYPES: ReadonlySet<string> = new Set(['cvc_national']);

export interface DealershipFooterIdentity {
  company_name: string;
  cui: string;
  reg_commerce: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
  email: string;
  website: string | null;
  iban: string | null;
  bank_name: string | null;
}

export interface DealershipChromeIdentity extends DealershipFooterIdentity {
  logo_base64: string | null;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BULLET = ' • ';

/** Trim + escape; whitespace-only values count as missing (null). */
function segment(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? escapeHtml(trimmed) : null;
}

function joinSegments(segments: Array<string | null>): string {
  return segments.filter((s): s is string => s !== null).join(BULLET);
}

/**
 * Builds the 3 centered identity footer lines for a dealership. Empty
 * lines (all segments missing) are dropped — the renderer stacks whatever
 * remains. Returned strings are HTML-escaped and safe to inject.
 */
export function buildDealershipFooterLines(dealership: DealershipFooterIdentity): string[] {
  const city = segment(dealership.city);
  const address = segment(dealership.address);
  const location = city && address ? `${city}, ${address}` : (city ?? address);
  const cui = segment(dealership.cui);

  const line1 = joinSegments([
    segment(dealership.company_name),
    location,
    segment(dealership.reg_commerce),
    cui ? `CUI ${cui}` : null,
  ]);

  const iban = segment(dealership.iban);
  const line2 = iban ? `Cont ${segment(dealership.bank_name) ?? 'bancar'}: ${iban}` : '';

  const line3 = joinSegments([
    segment(dealership.email),
    segment(dealership.website),
    segment(dealership.phone),
  ]);

  return [line1, line2, line3].filter((line) => line.length > 0);
}

/**
 * Single chrome constructor shared by generate-pdf and submit-to-docuseal
 * so both flows behave identically. Returns `undefined` (bare render) for
 * CHROMELESS_DOCUMENT_TYPES.
 */
export function buildContractChrome(
  dealership: DealershipChromeIdentity,
  documentType: string
): PdfRenderChrome | undefined {
  if (CHROMELESS_DOCUMENT_TYPES.has(documentType)) return undefined;
  const logo = dealership.logo_base64;
  return {
    logoBase64: logo ? (logo.startsWith('data:') ? logo : `data:image/png;base64,${logo}`) : null,
    companyName: dealership.company_name,
    footerLines: buildDealershipFooterLines(dealership),
    showPageNumbers: true,
  };
}
