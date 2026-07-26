import type { PdfRenderChrome } from '../renderer.js';
import { formatIban, resolveBankAccounts } from './bankAccounts.js';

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
 * Multi-tenant mapping:
 *   line 1 — {company_name} • {city}, {address} • {reg_commerce} • CUI {cui}
 *   line 2 — Cont {bank_name}: {iban} • Cont {bank_name}: {iban}
 *            (un rând per cont, separate prin același •; rândul lipsește de tot
 *            când dealershipul n-are niciun cont)
 *   line 3 — {email} • {website} • {phone}
 *
 * IBAN-ul se tipărește ÎN GRUPE DE 4, ca în footer1.xml al partenerului. Până
 * pe 26 iulie 2026 ieșea lipit („RO49AAAA1B31007593840000"), fiindcă rândul lua
 * coloana brută; acum trece prin `formatIban`, aceeași funcție care formatează
 * chip-urile.
 *
 * Missing segments are skipped along with their bullet separator (no
 * dangling •). All values are HTML-escaped — the renderer injects the
 * returned lines verbatim into the Puppeteer footerTemplate.
 */

/**
 * Official înstrăinare-dobândire form (cvc_national) has NO header/footer
 * in the source docx — it must render bare. generate-pdf routes through
 * `buildContractChrome`, which returns `undefined` for these types.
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
  /**
   * Conturile bancare, în ordinea de tipărire. Cele trei coloane plate de mai
   * jos sunt succedate de coloana `bank_accounts` (migrarea 20260726080912) și
   * dispar la faza 3; până atunci `resolveBankAccounts` cade pe ele când lista e
   * goală, deci subsolul funcționează în ambele stări.
   */
  bank_accounts: unknown;
  iban: string | null;
  bank_name: string | null;
  bank_branch: string | null;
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

  // Un „Cont X: IBAN" per cont, separate prin același •, exact ca la partener.
  // `segment` escapează, deci numele băncii — câmp liber — nu poate injecta HTML
  // în footerTemplate-ul pe care renderer-ul îl concatenează verbatim.
  const line2 = joinSegments(
    resolveBankAccounts(dealership.bank_accounts, dealership).map(
      (account) => `Cont ${segment(account.bank_name) ?? 'bancar'}: ${formatIban(account.iban)}`
    )
  );

  const line3 = joinSegments([
    segment(dealership.email),
    segment(dealership.website),
    segment(dealership.phone),
  ]);

  return [line1, line2, line3].filter((line) => line.length > 0);
}

/**
 * Chrome constructor used by generate-pdf. Returns `undefined` (bare render)
 * for CHROMELESS_DOCUMENT_TYPES.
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
