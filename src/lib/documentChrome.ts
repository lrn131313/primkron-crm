import type { DealershipChipData } from '@/hooks/useDocumentVariablesData';

/**
 * Client-side mirror of the PDF chrome logic in `api/_pdf/utils/footer.ts`.
 *
 * The editor preview (DocumentChromeBands) and the preview dialog need the
 * SAME header/footer the server bakes into the PDF, but `api/*` can't be
 * imported from `src/*` (Vercel bundles them separately). This is a
 * deliberate, small duplication — keep the two in sync. The PDF render
 * stays the source of truth for the final document; this is presentation
 * parity for the on-screen preview.
 */

/**
 * The official înstrăinare-dobândire form (cvc_national) prints bare — no
 * header/footer. Mirror of `CHROMELESS_DOCUMENT_TYPES` in footer.ts.
 */
const CHROMELESS_DOCUMENT_TYPES: ReadonlySet<string> = new Set(['cvc_national']);

export function hasDocumentChrome(documentType: string): boolean {
  return !CHROMELESS_DOCUMENT_TYPES.has(documentType);
}

const BULLET = ' • ';

function segment(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function joinSegments(segments: Array<string | null>): string {
  return segments.filter((s): s is string => s !== null).join(BULLET);
}

/**
 * Builds the up-to-3 identity footer lines for a dealership, mirroring
 * `buildDealershipFooterLines` (footer.ts). Empty lines are dropped.
 * Returns plain strings — React escapes them on render.
 */
export function buildDealershipFooterLines(dealership: DealershipChipData): string[] {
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
